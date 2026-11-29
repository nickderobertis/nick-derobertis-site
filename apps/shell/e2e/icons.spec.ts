import { expect, type Page, test } from "@playwright/test";
import { mappedGlyphNames } from "@site/design-system/icon-glyphs";
import {
  collectIcons,
  expectIconsAudited,
  iconGlyphProblems,
  siteRoutes,
} from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This workspace keeps each app's browser journeys on that app's own Nx e2e target by design (CLAUDE.md, Journeys): `shell:e2e` depends on `shell:prerender`, so every route below is the composed production artifact a visitor receives.
// llmlint: ignore-file[e2e_uses_accessible_selectors] Icons are decoration with no role of their own, so this audit reads every rendered `svg[data-icon]`; the lists, links and panes around them are still found by role and name.

// Every route, in both render paths, renders only glyphs the committed mapping
// holds, never the warning triangle and never a phone or map-marker glyph; and
// the site's contact links carry exactly its three channels' glyphs.

const contactGlyphs = ["envelope", "linkedin", "github"];

/** Each route's own standalone document: Home's is the Home host remote. */
const standalone = (path: string) => `remotes/${path || "home"}/`;

/** Scrolls the whole document so every lazily composed pane mounts. */
async function renderAll(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForLoadState("networkidle");
}

const report: string[] = [];

test.afterAll(async () => {
  await test.info().attach("rendered icons per route", {
    body: report.join("\n"),
    contentType: "text/plain",
  });
  console.log(report.join("\n"));
});

for (const route of siteRoutes()) {
  for (const [label, path] of [
    ["host-composed", route.path],
    ["standalone", standalone(route.path)],
  ] satisfies ReadonlyArray<readonly [string, string]>) {
    test(`/${route.path} ${label} renders only mapped glyphs, never a warning triangle or a phone or map marker`, async ({
      page,
    }) => {
      await page.goto(path, { waitUntil: "networkidle" });
      await expect(
        page.getByRole("heading", { name: route.heading }).first(),
      ).toBeVisible();
      await renderAll(page);
      const icons = await expectIconsAudited(page);
      expect(icons.length).toBeGreaterThan(0);
      for (const icon of icons)
        report.push(
          `/${route.path} ${label}: ${icon.iconClass} -> ${icon.glyph} (${icon.where})`,
        );

      // Every link a visitor can only see as an icon still has a name.
      const unnamed = await page.evaluate(() =>
        [...document.querySelectorAll("a")]
          .filter((link) => link.querySelector("svg[data-icon]"))
          .filter(
            (link) =>
              !(link.textContent ?? "").trim() &&
              !link.getAttribute("aria-label")?.trim() &&
              !link.querySelector("svg[aria-label]"),
          )
          .map((link) => link.href),
      );
      expect(unnamed).toEqual([]);

      if (label === "host-composed")
        for (const list of [
          page.getByRole("banner").getByRole("list", { name: "Contact" }),
          page
            .getByRole("contentinfo")
            .getByRole("list", { name: "Contact links" }),
        ])
          expect(
            (await collectIcons(page, list)).map(({ glyph }) => glyph),
          ).toEqual(contactGlyphs);
      if (route.path === "")
        expect(
          (
            await collectIcons(
              page,
              page.getByRole("navigation", { name: "Contact options" }),
            )
          ).map(({ glyph }) => glyph),
        ).toEqual(contactGlyphs);
    });
  }
}

// llmlint: ignore-block[tests_mirror_real_usage] Proving the audit fails needs glyphs the site never draws, so they are injected into a real page and read through the same collector the journeys above use.
test("the audit refuses a warning triangle, a phone glyph and an unmapped glyph on a real page", async ({
  page,
}) => {
  await page.goto("bio", { waitUntil: "networkidle" });
  await page
    .getByRole("heading", { name: "The Problem" })
    .evaluate((heading) => {
      for (const glyph of ["triangle-exclamation", "phone", "rocket"])
        heading.insertAdjacentHTML(
          "beforeend",
          `<svg data-icon="${glyph}" viewBox="0 0 512 512" aria-hidden="true"><path d="M0 0h512v512H0z"/></svg>`,
        );
    });
  const problems = iconGlyphProblems(
    await collectIcons(page),
    mappedGlyphNames,
  );
  expect(problems).toEqual([
    expect.stringContaining(
      '<svg data-icon="triangle-exclamation"> is the warning triangle, which no view may render',
    ),
    expect.stringContaining(
      '<svg data-icon="phone"> is a phone or map-marker glyph',
    ),
    expect.stringContaining(
      '<svg data-icon="rocket"> names a glyph the committed mapping',
    ),
  ]);
});
// llmlint: ignore-end[tests_mirror_real_usage]
