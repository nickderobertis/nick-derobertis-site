import { expect, test } from "@playwright/test";
import {
  heldDataJourneys,
  homePaneJourneys,
  paneRenderPaths,
  statefulHomePane,
} from "@site/e2e-harness";

homePaneJourneys("home-story");

const portrait = "Nick DeRobertis smiling outdoors in a blue blazer";
const teaser =
  "I am a serial entrepreneur and UF Finance Ph.D. graduate with a wide variety of skills. Currently I'm working as a CTO, engineer, and product manager across three positions. I enjoy engineering software solutions, researching finance topics, and sharing my knowledge with the world.";

heldDataJourneys("home-story", {
  url: "**/remotes/home-story/**",
  marker: "UF Finance Ph.D. graduate",
  content: (page) =>
    page.getByRole("region", { name: "Who am I?" }).getByText(teaser),
  image: (page) => page.getByRole("img", { name: portrait }),
});

const pane = statefulHomePane("home-story");

// llmlint: ignore-block[browser_journeys_run_against_the_built_app] This journey belongs to home-story's own e2e target, but it does run against the built app: that target depends on shell:prerender, and paneRenderPaths opens the resulting production artifact at both the remote's standalone document and the host-composed route. This workspace intentionally keeps each app's browser suite behind its app's affected Nx edge; extracting a second project would change scheduling ownership without changing the artifact this test drives.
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
    // llmlint: ignore[tests_mirror_real_usage] Whether an image decoded, and which file it decoded, is what naturalWidth and currentSrc report; the image is found by its alt text.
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
  });
}
// llmlint: ignore-end[browser_journeys_run_against_the_built_app]
