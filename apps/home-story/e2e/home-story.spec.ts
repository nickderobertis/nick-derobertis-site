import { expect, test } from "@playwright/test";
import {
  heldDataJourneys,
  homePaneJourneys,
  paneRenderPaths,
  statefulHomePane,
} from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design, as CLAUDE.md's Journeys section records: `home-story:e2e` depends on
// the production prerender, and scripts/serve/serve-e2e.mjs serves those built
// bytes, so every journey here drives the bundle a visitor receives rather than
// a dev server. Splitting them into a separate e2e project would restructure
// the whole workspace.

homePaneJourneys("home-story");

const portrait = "Nick DeRobertis smiling outdoors in a blue blazer";
const teaser =
  "I am a serial entrepreneur and UF Finance Ph.D. graduate with a wide variety of skills. Currently I'm working as a CTO, engineer, and product manager across three positions. I enjoy engineering software solutions, researching finance topics, and sharing my knowledge with the world.";

// llmlint: ignore[e2e_not_mocked] Holding the pane's data unresolved is the journey's subject, because only then does a browser see the pane's skeleton: the helper delays the server's own response and changes no byte of it, so the real boundary still runs.
heldDataJourneys("home-story", {
  url: "**/remotes/home-story/**",
  marker: "UF Finance Ph.D. graduate",
  content: (page) =>
    page.getByRole("region", { name: "Who am I?" }).getByText(teaser),
  image: (page) => page.getByRole("img", { name: portrait }),
});

const pane = statefulHomePane("home-story");

for (const renderPath of paneRenderPaths(pane)) {
  test(`the story shows the live site's teaser beside the original portrait ${renderPath.name}`, async ({
    page,
  }) => {
    await page.goto(renderPath.url);

    // The pane points its own `aria-labelledby` at this title, so the region
    // resolving to this name is the same fact as the heading arriving intact.
    const story = page.getByRole("region", { name: "Who am I?" });
    const title = story.getByRole("heading", { level: 2, name: "Who am I?" });
    await expect(title).toBeVisible();
    await expect(title).toHaveCSS("font-family", "Georgia, serif");
    await expect(title).toHaveCSS("color", "rgb(15, 42, 63)");
    await expect(story.getByText(teaser, { exact: true })).toBeVisible();
    await expect(
      story.getByRole("link", { name: "View Bio", exact: true }),
    ).toHaveAttribute("href", /\/nick-derobertis-site\/bio$/);

    // The original portrait, decoded from this remote's own AVIF or WebP.
    const image = story.getByRole("img", { name: portrait });
    await image.scrollIntoViewIfNeeded();
    await expect(image).toBeVisible();
    // llmlint: ignore-block[tests_mirror_real_usage] Which responsive rendition the browser picked, and that it decoded, is what the imagery contract requires and is not visible as page text: naturalWidth and currentSrc are the only way to prove the optimized derivative is what a visitor downloads. The image itself is found by its alt text.
    await expect
      .poll(() =>
        image.evaluate((element: HTMLImageElement) => element.naturalWidth),
      )
      .toBeGreaterThan(0);
    expect(
      await image.evaluate((element: HTMLImageElement) => element.currentSrc),
    ).toMatch(
      /\/nick-derobertis-site\/remotes\/home-story\/nick-derobertis-\d+\.[0-9a-f]+\.(?:avif|webp)$/,
    );
    // llmlint: ignore-end[tests_mirror_real_usage]
  });
}
