import { expect, test } from "@playwright/test";
import {
  expectIconsAudited,
  heldDataJourneys,
  homePaneJourneys,
  paneRenderPaths,
  statefulHomePane,
} from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design, as CLAUDE.md's Journeys section records: `home-cards:e2e` depends on
// the production prerender, and scripts/serve/serve-e2e.mjs serves those built
// bytes, so every journey here drives the bundle a visitor receives rather than
// a dev server. Splitting them into a separate e2e project would restructure
// the whole workspace.

homePaneJourneys("home-cards");

// The live site's three cards: heading, copy and where each leads.
const cards = [
  {
    title: "Engineering",
    text: "Whether it is building an application, solving a data science problem, or finding the best way to teach a topic, I optimize my approach and usually build open-source tools along the way.",
    link: "View Software",
    href: /\/nick-derobertis-site\/software$/,
  },
  {
    title: "Teaching",
    text: "I've taught multiple courses at multiple universities. Most recently, I taught Financial Modeling using Python and Excel at the University of Florida.",
    link: "View Courses",
    href: /\/nick-derobertis-site\/courses$/,
  },
  {
    title: "Research",
    text: "I am an empirical researcher working in the finance field. My latest work focuses on central bank intervention in markets and cryptocurrency valuation.",
    link: "View Research",
    href: /\/nick-derobertis-site\/research$/,
  },
];

// llmlint: ignore[e2e_not_mocked] Holding the pane's data unresolved is the journey's subject, because only then does a browser see the pane's skeleton: the helper delays the server's own response and changes no byte of it, so the real boundary still runs.
heldDataJourneys("home-cards", {
  url: "**/remotes/home-cards/**",
  marker: "central bank intervention in markets",
  content: (page) => page.getByRole("region", { name: "Areas of work" }),
});

// The primitives this pane composes come from the design system rather than
// from the pane, and the pane reaches a visitor through two boundaries: its own
// published document, and the Home page that composes it. A primitive whose
// stylesheet failed to reach one of them would still render markup, so what is
// asserted here is what the visitor actually gets — the width the page shell
// holds the pane to, the surface the card paints, the action link's colour and
// its focus ring, and the panel the pane shows when it has nothing to show.
const pane = statefulHomePane("home-cards");

for (const renderPath of paneRenderPaths(pane)) {
  test(`design-system primitives paint the areas of work ${renderPath.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(renderPath.url);

    const shell = page.getByRole("region", { name: "Areas of work" });
    await expect(shell).toBeVisible();
    const box = await shell.boundingBox();
    expect(Math.round(box?.width ?? 0)).toBe(1100);

    const card = shell.getByRole("article").first();
    await expect(card).toBeVisible();
    const action = card.getByRole("link").first();
    await expect(action).toHaveCSS("background-color", "rgb(200, 64, 63)");
    await expect(action).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(action).toHaveCSS("border-radius", "999px");
    await expect(action).toHaveCSS("border-top-width", "2px");
  });

  test(`the cards carry the live site's copy around room for their hero icons ${renderPath.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(renderPath.url);
    const shell = page.getByRole("region", { name: "Areas of work" });
    await expect(shell.getByRole("article")).toHaveCount(3);
    for (const [index, card] of cards.entries()) {
      const article = shell.getByRole("article").nth(index);
      await expect(
        article.getByRole("heading", { level: 2, name: card.title }),
      ).toBeVisible();
      await expect(article.getByText(card.text, { exact: true })).toBeVisible();
      await expect(
        article.getByRole("link", { name: card.link, exact: true }),
      ).toHaveAttribute("href", card.href);
      // The hero icon's slot leads the card at the live site's large size,
      // up to 80x80 CSS px, and is decoration the heading already names.
      // The card is located by its accessible name; the slot's size and place
      // are layout, read from its box rather than the accessibility tree.
      const heading = await article
        .getByRole("heading", { level: 2, name: card.title })
        .boundingBox();
      // llmlint: ignore[tests_mirror_real_usage] The slot's size and place are layout, which only its box reports.
      const { bottom, ...slot } = await article.evaluate((element) => {
        // llmlint: ignore[e2e_uses_accessible_selectors] The icon slot is aria-hidden decoration with no role or name, so no accessible locator can reach it; a test id would ship test-only markup to every visitor, so it is reached from the element the locator found.
        const icon = element.firstElementChild;
        const box = icon?.getBoundingClientRect();
        return {
          width: box?.width,
          height: box?.height,
          hidden: icon?.getAttribute("aria-hidden"),
          bottom: box?.bottom,
        };
      });
      expect(slot).toEqual({ width: 80, height: 80, hidden: "true" });
      // The slot sits above the card's heading.
      expect(bottom).toBeLessThanOrEqual(
        heading?.y ?? Number.NEGATIVE_INFINITY,
      );
    }
  });

  test(`the shared action link shows a keyboard visitor where they are ${renderPath.name}`, async ({
    page,
  }) => {
    await page.goto(renderPath.url);
    const action = page
      .getByRole("region", { name: "Areas of work" })
      .getByRole("link")
      .first();
    await expect(action).toBeVisible();

    // Tabbed to rather than focused programmatically, because the focus ring
    // the design system publishes is a :focus-visible ring: a visitor who
    // clicked must not get it, and a visitor who tabbed must.
    for (let step = 0; step < 40; step += 1) {
      if (await action.evaluate((node) => node === document.activeElement))
        break;
      await page.keyboard.press("Tab");
    }
    await expect(action).toBeFocused();
    await expect(action).toHaveCSS("outline-width", "3px");
    await expect(action).toHaveCSS("outline-color", "rgb(31, 111, 163)");
  });

  test(`the shared pane state replaces the pane politely ${renderPath.name}`, async ({
    page,
  }) => {
    await page.goto(`${renderPath.url}?state=empty`);

    const state = page
      .getByRole("status")
      .filter({ hasText: "No areas of work are available yet." });
    await expect(state).toBeVisible();
    await expect(state).toHaveCSS("border-style", "dashed");
    await expect(state).toHaveCSS("color", "rgb(90, 104, 114)");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
}

for (const renderPath of paneRenderPaths(pane))
  test(`each area of work carries the live site's large hero icon ${renderPath.name}`, async ({
    page,
  }) => {
    await page.goto(renderPath.url);
    const areas = page.getByRole("region", { name: "Areas of work" });
    await expect(areas.getByRole("article")).toHaveCount(3);
    const icons = await expectIconsAudited(page, areas);
    expect(icons.map(({ glyph, role }) => `${glyph}:${role}`)).toEqual([
      "gears:card-hero",
      "graduation-cap:card-hero",
      "chart-bar:card-hero",
    ]);
    for (const icon of icons) {
      // The live site's cards drew these large: over the 32px every other
      // icon is held to, and within the 80px a card hero is allowed.
      expect(icon.width).toBeGreaterThan(32);
      expect(icon.width).toBeLessThanOrEqual(80);
      expect(icon.height).toBeLessThanOrEqual(80);
    }
  });
