import { expect, type Locator, type Page, test } from "@playwright/test";
import { cvDataClient } from "@site/data-access-core/bundled";
import { iconGlyph } from "@site/design-system/icon-glyphs";
import { onDarkTokens, paletteTokens } from "@site/design-system/tokens";
import {
  computedColour,
  expectIcon,
  filledGlyphProblems,
  measurePaint,
  minimumGlyphSolidity,
  parseCssColor,
  type Rgba,
  sameColour,
  solidMarkProblems,
} from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This workspace keeps each app's browser journeys on that app's own Nx e2e target by design (CLAUDE.md, Journeys): research:e2e depends on shell:prerender, so both render paths these tests open are the composed production bundle Pages publishes, never a development server.
// llmlint: ignore-file[tests_mirror_real_usage] The criterion this journey proves asks for every category on both card backgrounds and allows a fixture to switch the variant, so it swaps each pane's own light/dark class rather than adding a page state no visitor reaches; and the refused cases inject an outline, a pale fill and a translucent mark into a real chip, because proving the check fails needs an icon the site never draws.
// llmlint: ignore-file[e2e_uses_accessible_selectors] A category's mark is decoration hidden from the accessibility tree, so it has no role to be found by; each one is reached inside its category's list item, which is found by role and name.

const renderPaths: ReadonlyArray<{ label: string; path: string }> = [
  { label: "host-composed", path: "research" },
  { label: "standalone", path: "remotes/research/" },
];

// The full vendored domain: the page itself reads a slice without the SVG
// text, so which categories carry an original mark is read from here.
const categories = cvDataClient.domain("research").categories ?? [];

/** A token's `#rrggbb` value as an opaque colour. */
function hexColour(value: string | undefined): Rgba {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value ?? "");
  if (!match) throw new Error(`not a #rrggbb token value: ${value}`);
  return [
    Number.parseInt(match[1] ?? "", 16),
    Number.parseInt(match[2] ?? "", 16),
    Number.parseInt(match[3] ?? "", 16),
    1,
  ];
}

// The mark colour of each surface, read from the tokens the design system
// records: the category text's navy on a light card, the on-dark mark token
// on a dark one.
const lightMark = hexColour(paletteTokens["--navy"]);
const darkMark = hexColour(onDarkTokens["--on-dark-mark"]);

const categoryItems = (page: Page, name: string) =>
  page
    .getByRole("list", { name: "Research categories" })
    .getByRole("listitem")
    .filter({
      hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`),
    });

/** The opaque colour behind a category chip: its own fill, or its pane's. */
async function chipBackground(item: Locator): Promise<Rgba> {
  return parseCssColor(
    await item.evaluate((node) => {
      for (let at: Element | null = node; at; at = at.parentElement) {
        const fill = getComputedStyle(at).backgroundColor;
        if (fill !== "rgba(0, 0, 0, 0)") return fill;
      }
      return "rgb(255, 255, 255)";
    }),
  );
}

for (const renderPath of renderPaths) {
  test.describe(`research category icons ${renderPath.label}`, () => {
    test("draws each category's glyph, or its original mark from the remote's derivative", async ({
      page,
    }) => {
      const responses = new Map<string, number>();
      page.on("response", (response) =>
        responses.set(response.url(), response.status()),
      );
      await page.goto(renderPath.path);
      for (const category of categories) {
        const item = categoryItems(page, category.name).first();
        await expect(item).toBeVisible();
        if (category.logo_svg_text) {
          // The original mark replaces the glyph: hidden beside the name.
          await expect(item.locator("svg")).toHaveCount(0);
          const mark = item.locator(
            `.category-mark[data-mark="${category.id}"]`,
          );
          await expect(mark).toHaveAttribute("aria-hidden", "true");
          const box = await mark.boundingBox();
          expect(box?.width).toBeLessThanOrEqual(32);
          expect(box?.height).toBeLessThanOrEqual(32);
          const url = await mark.evaluate((node) => {
            const image = getComputedStyle(node).maskImage;
            return /url\("?([^")]+)"?\)/.exec(image)?.[1] ?? "";
          });
          expect(url).toMatch(
            new RegExp(
              `/remotes/research/logo-${category.id}\\.[0-9a-f]+\\.svg$`,
            ),
          );
          await expect.poll(() => responses.get(url)).toBe(200);
          continue;
        }
        const iconClass = category.logo_fa_icon_class_str;
        if (!iconClass) continue;
        const glyph = iconGlyph(iconClass)?.glyph.iconName;
        expect(glyph, `${category.id} names ${iconClass}`).toBeDefined();
        await expectIcon(page, item, glyph ?? "");
      }
    });

    test.describe("on both card backgrounds", () => {
      // Twice the pixels, so a line two CSS pixels wide still has a core of
      // fully painted pixels to read its colour from.
      test.use({ deviceScaleFactor: 2 });

      test("paints every glyph filled and every mark solid, in the surface's one mark colour", async ({
        page,
      }) => {
        await page.goto(renderPath.path);
        await expect(
          page.getByRole("region", { name: "Working Papers" }),
        ).toBeVisible();
        const measured: string[] = [];
        // Every pane is shown as rendered, then with its light and dark
        // variants swapped, so every category is seen on both backgrounds.
        for (const pass of ["as rendered", "swapped"] as const) {
          if (pass === "swapped")
            await page.evaluate(() => {
              for (const pane of document.querySelectorAll(".research-project"))
                pane.classList.toggle("research-project-dark");
            });
          const seen = new Map<string, Set<string>>();
          for (const category of categories) {
            for (const item of await categoryItems(page, category.name).all()) {
              await item.scrollIntoViewIfNeeded();
              const background = await chipBackground(item);
              const surface = background[0] > 128 ? "light" : "dark";
              if (seen.get(surface)?.has(category.id)) continue;
              seen.set(
                surface,
                (seen.get(surface) ?? new Set()).add(category.id),
              );
              const mark = item.locator(".category-mark, svg").first();
              const markColour = await (category.logo_svg_text
                ? computedColour(mark, "backgroundColor")
                : computedColour(mark, "color"));
              const stats = await measurePaint(mark, background);
              const where = `${category.id} on ${surface}`;
              const problems = category.logo_svg_text
                ? solidMarkProblems(where, stats, markColour, background)
                : filledGlyphProblems(where, stats, background);
              expect(problems).toEqual([]);
              // Glyphs and marks on one background share one mark colour.
              expect(sameColour(stats.core, markColour), where).toBe(true);
              expect(
                sameColour(
                  markColour,
                  surface === "light" ? lightMark : darkMark,
                ),
                where,
              ).toBe(true);
              measured.push(
                `${where}: ${category.logo_svg_text ? "mark" : "glyph"} solidity ${(stats.solidity * 100).toFixed(0)}%`,
              );
            }
          }
          // Each surface's pass covers every category the page shows there.
          for (const ids of seen.values()) expect(ids.size).toBeGreaterThan(0);
        }
        const covered = (surface: string) =>
          new Set(
            measured
              .filter((line) => line.includes(` on ${surface}:`))
              .map((line) => line.split(" on ")[0]),
          );
        expect([...covered("light")].sort()).toEqual(
          categories.map(({ id }) => id).sort(),
        );
        expect([...covered("dark")].sort()).toEqual(
          categories.map(({ id }) => id).sort(),
        );
        await test.info().attach("measured category icons", {
          body: measured.join("\n"),
          contentType: "text/plain",
        });
      });

      test("refuses a stroke-only outline, a pale fill and a translucent mark", async ({
        page,
      }) => {
        await page.goto(renderPath.path);
        // On the light card, where a pale grey cannot read.
        await page.evaluate(() => {
          for (const pane of document.querySelectorAll(".research-project"))
            pane.classList.remove("research-project-dark");
        });
        const glyphItem = categoryItems(page, "Liquidity").first();
        const markItem = categoryItems(page, "Options").first();
        await glyphItem.scrollIntoViewIfNeeded();
        const background = await chipBackground(glyphItem);
        // The regular style's outline circle, as Font Awesome draws an outline
        // glyph: a 48-unit ring on its 512 grid, filled with nothing.
        await glyphItem.locator("svg").evaluate((svg) => {
          svg.innerHTML =
            '<circle cx="256" cy="256" r="200" fill="none" stroke="currentColor" stroke-width="48"/>';
        });
        const outline = await measurePaint(
          glyphItem.locator("svg"),
          background,
        );
        expect(outline.solidity).toBeLessThan(minimumGlyphSolidity);
        expect(filledGlyphProblems("outline", outline, background)).toEqual([
          expect.stringContaining("an outline rather than a filled glyph"),
        ]);

        await glyphItem.locator("svg").evaluate((svg) => {
          svg.innerHTML = '<circle cx="256" cy="256" r="224"/>';
          svg.setAttribute("style", "color: rgb(204, 204, 204)");
        });
        const pale = await measurePaint(glyphItem.locator("svg"), background);
        expect(filledGlyphProblems("pale", pale, background)).toEqual([
          expect.stringContaining("under 3:1"),
        ]);

        await markItem.scrollIntoViewIfNeeded();
        const mark = markItem.locator(".category-mark");
        const markColour = await computedColour(mark, "backgroundColor");
        const markBackground = await chipBackground(markItem);
        await mark.evaluate((node) => {
          node.setAttribute(
            "style",
            `${node.getAttribute("style")}; opacity: 0.4`,
          );
        });
        const translucent = await measurePaint(mark, markBackground);
        expect(
          solidMarkProblems(
            "translucent",
            translucent,
            markColour,
            markBackground,
          ),
        ).toContainEqual(expect.stringContaining("pale or translucent"));
        await mark.evaluate((node) => {
          node.setAttribute(
            "style",
            `${node.getAttribute("style")?.replace("; opacity: 0.4", "")}; background-color: rgb(204, 204, 204)`,
          );
        });
        const paleMark = await measurePaint(mark, markBackground);
        expect(
          solidMarkProblems("pale mark", paleMark, markColour, markBackground),
        ).toContainEqual(expect.stringContaining("pale or translucent"));
      });
    });
  });
}
