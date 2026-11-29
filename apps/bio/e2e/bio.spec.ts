import { expect, type Page, test } from "@playwright/test";
import { expectIcon, routeJourneys } from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This workspace keeps each app's browser journeys on that app's own Nx e2e target by design (CLAUDE.md, Journeys), and the journeys still drive the built artifact: bio:e2e depends on shell:prerender, so both render paths these tests open are the composed production bundle Pages publishes, never a development server. Splitting a separate e2e project out is a workspace-wide restructuring this change does not make.

const renderPaths: ReadonlyArray<{ name: string; path: string }> = [
  { name: "host-composed", path: "bio" },
  { name: "standalone", path: "remotes/bio/" },
];

const chapters = (page: Page) =>
  page.getByRole("region", { name: /^(Early Days|Philosophy|Day to Day)$/ });

routeJourneys("bio", {
  hero: {
    alt: "A mosaic of brightly coloured triangles",
    image: "story-cover",
  },
  contentChunk: "bio-content",
  sections: chapters,
});

/** The story page's sections and copy, as the live site's /bio shows them. */
async function expectBiography(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Optimizing Life", level: 1 }),
  ).toBeVisible();
  await expect(chapters(page)).toHaveCount(3);
  const headings: ReadonlyArray<{ name: string; level: 2 | 3 | 4 }> = [
    { name: "Early Days", level: 2 },
    { name: "Philosophy", level: 2 },
    {
      name: "Continuous Learning, Innovation, and Open Collaboration",
      level: 3,
    },
    { name: "Reproducible Research", level: 3 },
    { name: "The Problem", level: 4 },
    { name: "The Solution", level: 4 },
    { name: "Day to Day", level: 2 },
  ];
  for (const heading of headings)
    await expect(
      page.getByRole("heading", { ...heading, exact: true }),
    ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "many of these tools" }),
  ).toHaveAttribute("href", "https://github.com/nickderobertis");
}

for (const renderPath of renderPaths) {
  test(`${renderPath.name} renders the complete biography`, async ({
    page,
  }) => {
    await page.goto(renderPath.path);
    await expectBiography(page);
    for (const passage of [
      /born and raised in Virginia and from an early age I realized I only had limited time on this planet/,
      /I always try to learn something new and usually develop some tools along the way/,
      /research studies were consistently open and reproducible/,
      /easily spans tens of thousands of lines of code/,
      /executing a single line of code and this is how I structure all my projects/,
      /share it openly with the world/,
      /My wife and I are currently traveling around the U\.S\. with our cat and dog\./,
    ])
      await expect(page.getByText(passage)).toBeVisible();
  });

  test(`${renderPath.name} exposes loading, empty, and error states`, async ({
    page,
  }) => {
    await page.goto(`${renderPath.path}?bio-view=loading`, {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("status", { name: "Loading biography", exact: true }),
    ).toBeVisible();
    await expectBiography(page);

    await page.goto(`${renderPath.path}?bio-view=empty`);
    await expect(page.getByRole("status")).toContainText(
      "Biography coming soon",
    );
    await expect(page.getByRole("status")).toContainText(
      "There is no biography to show yet.",
    );
    await expect(chapters(page)).toHaveCount(0);

    await page.goto(`${renderPath.path}?bio-view=error`);
    await expect(page.getByRole("alert")).toContainText(
      "Biography unavailable",
    );
    await expect(page.getByRole("alert")).toContainText(
      "The biography could not be displayed.",
    );
    await expect(chapters(page)).toHaveCount(0);
  });

  for (const viewport of [
    { name: "mobile", width: 390, height: 844 },
    { name: "tablet", width: 783, height: 1024 },
    { name: "desktop", width: 1455, height: 900 },
  ]) {
    test(`${renderPath.name} matches the ${viewport.name} biography layout`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto(renderPath.path);
      await expectBiography(page);
      const article = page.getByRole("article", { name: "Optimizing Life" });
      const box = await article.boundingBox();
      expect(box).not.toBeNull();
      expect(box?.width).toBeCloseTo(viewport.width, 0);
      await expect(article).toHaveCSS("overflow", "hidden");
      // The story reads in a column no wider than a comfortable line.
      const chapter = await chapters(page).first().boundingBox();
      expect(chapter?.width).toBeLessThanOrEqual(46 * 16);
    });
  }
}

test("the legacy story route redirects to the host-composed biography", async ({
  page,
}) => {
  await page.goto("story");
  await expect(page).toHaveURL(/\/bio$/);
  await expectBiography(page);
});

for (const renderPath of renderPaths)
  test(`${renderPath.name} marks the story's four headings with the live site's icons`, async ({
    page,
  }) => {
    await page.goto(renderPath.path);
    for (const [name, glyph] of [
      ["Continuous Learning, Innovation, and Open Collaboration", "lightbulb"],
      ["Reproducible Research", "recycle"],
      ["The Problem", "circle-exclamation"],
      ["The Solution", "circle-check"],
    ] satisfies ReadonlyArray<readonly [string, string]>) {
      const heading = page.getByRole("heading", { name, exact: true });
      await heading.scrollIntoViewIfNeeded();
      const icon = await expectIcon(page, heading, glyph);
      // Solid in the heading's own colour.
      const colour = await heading.evaluate(
        (node) => getComputedStyle(node).color,
      );
      expect(icon.fill, name).toBe(colour);
    }
    // llmlint: ignore-block[e2e_uses_accessible_selectors] The warning triangle would be decoration with no role; the attribute Icon writes is the only way to prove it is absent.
    await expect(
      page.locator('svg[data-icon="triangle-exclamation"]'),
    ).toHaveCount(0);
    // llmlint: ignore-end[e2e_uses_accessible_selectors]
  });
