import { expect, type Locator, test } from "@playwright/test";
import { buildAwardCards } from "@site/data-access-awards";
import { awardsArtifact } from "@site/data-access-core/domains/awards";
import { validateCvDomain } from "@site/data-access-core/validators";
import { iconGlyph } from "@site/design-system/icon-glyphs";
import {
  computedColour,
  expectIcon,
  expectSolidMark,
  expectSolidMarkFixturesRefused,
  heldDataJourneys,
  sameColour,
} from "@site/e2e-harness";

// Only the awards domain module, validated here, so a change to another CV
// domain never selects this suite.
const awardsDomain = validateCvDomain("awards", awardsArtifact);

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design, as CLAUDE.md's Journeys section records: `awards:e2e` depends on
// the production prerender, and scripts/serve/serve-e2e.mjs serves those built
// bytes, so every journey here drives the bundle a visitor receives rather than
// a dev server. Splitting them into a separate e2e project would restructure
// the whole workspace.

// llmlint: ignore[e2e_not_mocked] Holding the pane's data unresolved is the journey's subject, because only then does a browser see the pane's skeleton: the helper delays the server's own response and changes no byte of it, so the real boundary still runs.
heldDataJourneys("awards", {
  url: "**/cv-data/domains/awards.json*",
  marker: "GMAT",
  content: (page) => page.getByRole("region", { name: "Selected awards" }),
  image: (page) => page.getByRole("img", { name: "Laurel wreath" }),
});

/** The derivative a mark's CSS mask draws, as an absolute URL. */
async function maskSource(mark: Locator): Promise<string> {
  return mark.evaluate(
    (node) =>
      /url\("?([^")]+)"?\)/.exec(getComputedStyle(node).maskImage)?.[1] ?? "",
  );
}

const renderPaths: readonly { label: string; path: string }[] = [
  { label: "host-composed", path: "" },
  { label: "standalone", path: "remotes/awards/" },
];

type Viewport = { name: string; width: number; height: number };

const phone: Viewport = { name: "mobile", width: 345, height: 844 };
const viewports: readonly Viewport[] = [
  { name: "desktop", width: 1110, height: 900 },
  { name: "tablet", width: 690, height: 1024 },
  phone,
];

const dataBoundaryStates: readonly {
  scenario: string;
  heading: string;
  role: "status" | "alert";
}[] = [
  { scenario: "empty", heading: "No awards yet", role: "status" },
  { scenario: "error", heading: "Awards unavailable", role: "alert" },
  // A 200 the CV schema rejects: the pane's validator is the only thing between
  // that answer and a visitor, so it has to land on the same recovery panel.
  // llmlint: ignore[browser_journeys_run_against_the_built_app, expensive_tests_stay_behind_their_own_edge] Each remote owns one suite behind its own Nx edge, and `awards:e2e` serves the composed artifact.
  { scenario: "schema-invalid", heading: "Awards unavailable", role: "alert" },
];

for (const renderPath of renderPaths) {
  test.describe(`awards ${renderPath.label}`, () => {
    test("renders the selected awards subset with optional card content", async ({
      page,
    }) => {
      await page.goto(renderPath.path);
      await expect(
        page.getByRole("heading", { name: "Selected awards" }),
      ).toBeAttached();
      const pane = page.getByRole("region", { name: "Selected awards" });
      await expect(pane.getByRole("article")).toHaveCount(4);
      const detailed = pane.getByRole("article", {
        name: "Graduate Management Admission Test (GMAT)",
      });
      await expect(detailed).toContainText("2014");
      expect(await detailed.ariaSnapshot()).toContain("2014");
      await expect(detailed.getByRole("listitem")).toHaveText([
        "780 score",
        "99.6 percentile",
      ]);
      await expect(
        detailed.getByText("780 score", { exact: true }),
      ).toHaveCount(1);
      await expect(
        detailed.getByText("99.6 percentile", { exact: true }),
      ).toHaveCount(1);
      const simple = pane.getByRole("article", {
        name: "Finance Student of the Year",
      });
      await expect(simple).toContainText("2013");
      await expect(simple.getByRole("listitem")).toHaveText([
        "Virginia Commonwealth University",
      ]);
    });

    test("marks each award with the live site's laurel, from this remote's own SVG", async ({
      page,
    }) => {
      await page.goto(renderPath.path);
      const pane = page.getByRole("region", { name: "Selected awards" });
      await expect(pane.getByRole("article")).toHaveCount(4);
      for (const card of await pane.getByRole("article").all()) {
        const laurel = card.getByRole("img", { name: "Laurel wreath" });
        await laurel.scrollIntoViewIfNeeded();
        await expect(laurel).toBeVisible();
        // llmlint: ignore-block[tests_mirror_real_usage] Which responsive rendition the browser picked, and that it decoded, is what the imagery contract requires and is not visible as page text: naturalWidth and currentSrc are the only way to prove the optimized derivative is what a visitor downloads. The image itself is found by its alt text.
        await expect
          .poll(() =>
            laurel.evaluate(
              (element: HTMLImageElement) => element.naturalWidth,
            ),
          )
          .toBeGreaterThan(0);
        expect(
          await laurel.evaluate(
            (element: HTMLImageElement) => element.currentSrc,
          ),
        ).toMatch(
          /\/nick-derobertis-site\/remotes\/awards\/laurel\.[0-9a-f]+\.svg$/,
        );
        // llmlint: ignore-end[tests_mirror_real_usage]
      }
      // The live site's pane, award by award: its title, then its details.
      await expect(pane.getByRole("heading", { level: 3 })).toHaveText([
        "Ph.D. Student Teaching Award",
        "Global Semi-Finalist",
        "Graduate Management Admission Test (GMAT)",
        "Finance Student of the Year",
      ]);
    });

    test("marks every award with the icon and the mark the CV names for it", async ({
      page,
    }) => {
      const responses = new Map<string, number>();
      page.on("response", (response) =>
        responses.set(response.url(), response.status()),
      );
      await page.goto(`${renderPath.path}?awards-view=all`);
      const pane = page.getByRole("region", { name: "Awards & honors" });
      const cards = buildAwardCards(awardsDomain);
      await expect(pane.getByRole("article")).toHaveCount(cards.length);
      for (const award of cards) {
        const card = pane.getByRole("article", { name: award.title });
        await card.scrollIntoViewIfNeeded();
        // llmlint: ignore[e2e_uses_accessible_selectors] The emblem is the card's decoration and has no role of its own; its images are still found by their alt text below.
        const emblem = card.locator(".award-emblem");
        if (award.iconClass) {
          const glyph = iconGlyph(award.iconClass)?.glyph.iconName;
          expect(glyph, `${award.id} names ${award.iconClass}`).toBeDefined();
          await expectIcon(page, emblem, glyph ?? "");
        } else {
          // llmlint: ignore[e2e_uses_accessible_selectors] The emblem's svg is aria-hidden decoration with no role or name, as at the other icon sites.
          await expect(emblem.locator("svg")).toHaveCount(0);
        }
        const mark = emblem.getByRole("img", { name: `${award.title} logo` });
        if (!award.logoSource) {
          await expect(mark).toHaveCount(0);
          continue;
        }
        // The award's own mark renders inside its laurel, drawn as a mask of
        // this remote's derivative of the SVG the CV carries.
        await expect(mark).toBeVisible();
        const source = await maskSource(mark);
        expect(source).toMatch(
          /\/nick-derobertis-site\/remotes\/awards\/logo-[a-z]+\.[0-9a-f]+\.svg$/,
        );
        await expect.poll(() => responses.get(source)).toBe(200);
        const laurel = await emblem
          .getByRole("img", { name: "Laurel wreath" })
          .boundingBox();
        const box = await mark.boundingBox();
        expect(box?.x).toBeGreaterThanOrEqual(laurel?.x ?? Infinity);
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
          (laurel?.x ?? 0) + (laurel?.width ?? 0),
        );
      }
      // Every award the CV gives an icon or a mark is one this view shows.
      expect(
        cards.filter((award) => award.iconClass || award.logoSource).length,
      ).toBeGreaterThan(0);
    });

    test.describe("at twice the pixels", () => {
      // A mark's thinnest strokes still have fully painted pixels to read.
      test.use({ deviceScaleFactor: 2 });

      test("paints every recovered award mark in one solid, opaque mark colour, shared with its glyph", async ({
        page,
      }) => {
        await page.goto(`${renderPath.path}?awards-view=all`);
        const pane = page.getByRole("region", { name: "Awards & honors" });
        const marked = buildAwardCards(awardsDomain).filter(
          (award) => award.logoSource,
        );
        expect(marked.length).toBeGreaterThan(0);
        for (const award of marked) {
          const card = pane.getByRole("article", { name: award.title });
          const mark = card.getByRole("img", { name: `${award.title} logo` });
          const { markColour } = await expectSolidMark(mark, award.id);
          // The glyph beside any mark is painted in that same mark colour.
          // llmlint: ignore-block[e2e_uses_accessible_selectors] The emblem's marks share one decorative container with no role; its colour is what a glyph beside the mark is painted in.
          const glyphColour = await computedColour(
            card.locator(".award-marks"),
            "color",
          );
          // llmlint: ignore-end[e2e_uses_accessible_selectors]
          expect(sameColour(glyphColour, markColour), award.id).toBe(true);
        }
      });

      // llmlint: ignore[tests_mirror_real_usage] Proving the solid-mark check fails needs a mark the site never draws, so a real mark is restyled translucent and pale in place, measured through the same check, and restored.
      test("refuses a translucent or pale award mark", async ({ page }) => {
        await page.goto(`${renderPath.path}?awards-view=all`);
        const pane = page.getByRole("region", { name: "Awards & honors" });
        for (const award of buildAwardCards(awardsDomain).filter(
          (candidate) => candidate.logoSource,
        ))
          await expectSolidMarkFixturesRefused(
            pane
              .getByRole("article", { name: award.title })
              .getByRole("img", { name: `${award.title} logo` }),
            award.id,
          );
      });
    });

    test("renders all awards and their statistics", async ({ page }) => {
      await page.goto(`${renderPath.path}?awards-view=all`);
      await expect(
        page.getByRole("heading", { name: "Awards & honors" }),
      ).toBeAttached();
      const pane = page.getByRole("region", { name: "Awards & honors" });
      await expect(pane.getByRole("article")).toHaveCount(7);
      await expect(pane.getByRole("definition")).toHaveText([
        "7",
        "2010–2019",
        "4",
      ]);
      await expect(
        pane.getByRole("article", {
          name: "Warrington Finance Ph.D. Research Grants",
        }),
      ).toContainText("$2000/yr");
    });

    for (const state of dataBoundaryStates) {
      test(`renders the ${state.scenario} data-boundary state`, async ({
        page,
      }) => {
        const responsePromise = page.waitForResponse(
          (response) =>
            response.url().includes("/cv-data/domains/awards.json") &&
            response.url().includes(`scenario=${state.scenario}`),
        );
        await page.goto(`${renderPath.path}?awards-scenario=${state.scenario}`);
        const response = await responsePromise;
        expect(response.status()).toBe(state.scenario === "error" ? 503 : 200);
        const statePanel = page.getByRole(state.role);
        await expect(
          statePanel.getByRole("heading", { name: state.heading }),
        ).toBeVisible();
        await expect(
          page.getByRole("article", {
            name: /GMAT Score|Finance Student of the Year/,
          }),
        ).toHaveCount(0);
      });
    }

    test("renders its skeleton while the awards boundary is pending", async ({
      page,
    }) => {
      // The pane asks for its awards only once its own page code has arrived,
      // and the served loading scenario then holds that response open from
      // there, so the window this asserts in belongs to the request the pane
      // really makes rather than to whichever of the two the machine finished
      // first.
      await page.goto(`${renderPath.path}?awards-scenario=loading`);
      await expect(
        page.getByRole("status", { name: "Loading awards", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Selected awards" }),
      ).toBeAttached();
    });

    for (const viewport of viewports)
      for (const view of [
        {
          label: "selected-awards",
          query: "",
          name: "Selected awards",
          cards: 4,
        },
        {
          label: "all-awards",
          query: "?awards-view=all",
          name: "Awards & honors",
          cards: 7,
        },
      ]) {
        test(`fits the ${viewport.name} ${view.label} viewport`, async ({
          page,
        }) => {
          await page.setViewportSize(viewport);
          await page.goto(`${renderPath.path}${view.query}`);
          const pane = page.getByRole("region", { name: view.name });
          await expect(pane).toBeVisible();
          await expect(pane.getByRole("article")).toHaveCount(view.cards);
          const box = await pane.boundingBox();
          expect(box?.x).toBeGreaterThanOrEqual(0);
          expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
            viewport.width + 1,
          );
          // Every card has to wrap inside the pane: a grid that overflows it
          // pushes an award off the side of a phone with nothing to scroll to.
          const overflow = await pane.evaluate(
            (element) => element.scrollWidth - element.clientWidth,
          );
          expect(overflow).toBeLessThanOrEqual(1);
        });
      }

    for (const state of dataBoundaryStates)
      test(`fits the ${state.scenario} state onto a phone`, async ({
        page,
      }) => {
        await page.setViewportSize(phone);
        await page.goto(`${renderPath.path}?awards-scenario=${state.scenario}`);
        const statePanel = page
          .getByRole(state.role)
          .filter({ has: page.getByRole("heading", { name: state.heading }) });
        await expect(statePanel).toBeVisible();
        const box = await statePanel.boundingBox();
        expect(box?.x).toBeGreaterThanOrEqual(0);
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
          phone.width + 1,
        );
      });
  });
}
