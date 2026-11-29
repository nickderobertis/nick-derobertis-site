import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  black,
  composite,
  contrastRatio,
  heldDataJourneys,
  homePaneJourneys,
  paneRenderPaths,
  parseCssColor,
  relativeLuminance,
  remoteContract,
  requiredContrast,
  white,
} from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design, as CLAUDE.md's Journeys section records: `home-carousel:e2e` depends on
// the production prerender, and scripts/serve/serve-e2e.mjs serves those built
// bytes, so every journey here drives the bundle a visitor receives rather than
// a dev server. Splitting them into a separate e2e project would restructure
// the whole workspace.

homePaneJourneys("home-carousel");

interface Slide {
  title: string;
  text: string;
  link: string;
  href: RegExp;
  banner: string;
  file: string;
}

// The live site's carousel, slide by slide, over the original banner each
// slide shows.
const slides: readonly [Slide, Slide, Slide, Slide] = [
  {
    title: "Serial Founder & Full-Stack Software Engineer",
    text: "CTO of multiple startups, experienced in creating full web and mobile applications, maintainer of dozens of open-source packages",
    link: "Software Projects",
    href: /\/nick-derobertis-site\/software$/,
    banner: "JavaScript source code glowing on a dark screen",
    file: "software-engineering-banner",
  },
  {
    title: "Finance Ph.D. Researcher",
    text: "Research focuses on market intervention, alternative assets, and behavioral finance",
    link: "Research",
    href: /\/nick-derobertis-site\/research$/,
    banner: "Trading screens showing candlestick charts and price tables",
    file: "finance-research-banner",
  },
  {
    title: "Data Scientist",
    text: "Highly proficient at extracting insights from data, effective at summarizing and visualizing insights",
    link: "Skills",
    href: /\/nick-derobertis-site\/#skills-pane$/,
    banner: "A glowing circuit-board illustration of a human head",
    file: "data-science-banner",
  },
  {
    title: "Effective Teacher and Communicator",
    text: "Experienced in teaching hundreds of students across multiple courses both in-person and online",
    link: "Courses",
    href: /\/nick-derobertis-site\/courses$/,
    banner: "An empty classroom with rows of desks facing a projector screen",
    file: "teaching-banner",
  },
];

const carousel = remoteContract("home-carousel");

// llmlint: ignore[e2e_not_mocked] Holding the pane's data unresolved is the journey's subject, because only then does a browser see the pane's skeleton: the helper delays the server's own response and changes no byte of it, so the real boundary still runs.
heldDataJourneys("home-carousel", {
  url: "**/remotes/home-carousel/**",
  marker: "CTO of multiple startups",
  content: (page) => page.getByRole("heading", { name: slides[0].title }),
  image: (page) => page.getByRole("img", { name: slides[0].banner }),
});

function region(page: Page) {
  return page.getByRole("region", { name: "Featured work" });
}

/** The natural width and current source of the image the visitor sees. */
async function decoded(image: Locator) {
  // llmlint: ignore-block[tests_mirror_real_usage] Which responsive rendition the browser picked, and that it decoded, is what the imagery contract requires and is not visible as page text: naturalWidth and currentSrc are the only way to prove the optimized derivative is what a visitor downloads. The image itself is found by its alt text.
  return image.evaluate((element: HTMLImageElement) => ({
    naturalWidth: element.naturalWidth,
    currentSrc: element.currentSrc,
  }));
  // llmlint: ignore-end[tests_mirror_real_usage]
}

for (const path of paneRenderPaths(carousel)) {
  test(`carousel shows each slide over its own original banner in turn ${path.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(path.url);
    const pane = region(page);
    for (const [index, slide] of slides.entries()) {
      await expect(pane.getByText(`Story ${index + 1} of 4`)).toBeVisible();
      await expect(
        pane.getByRole("heading", { level: 1, name: slide.title }),
      ).toBeVisible();
      await expect(pane.getByText(slide.text, { exact: true })).toBeVisible();
      await expect(
        pane.getByRole("link", { name: slide.link, exact: true }),
      ).toHaveAttribute("href", slide.href);
      const banner = pane.getByRole("img", { name: slide.banner });
      await expect(banner).toBeVisible();
      // Only the shown slide's banner is in the accessibility tree.
      await expect(pane.getByRole("img")).toHaveCount(1);
      await expect
        .poll(async () => (await decoded(banner)).naturalWidth)
        .toBeGreaterThan(0);
      const { currentSrc } = await decoded(banner);
      expect(currentSrc).toMatch(
        new RegExp(
          `/nick-derobertis-site/remotes/home-carousel/${slide.file}-\\d+\\.[0-9a-f]+\\.(?:avif|webp)$`,
        ),
      );
      await pane.getByRole("button", { name: "Next featured story" }).click();
    }
    // Past the last slide the rotation wraps to the first.
    await expect(
      pane.getByRole("heading", { level: 1, name: slides[0].title }),
    ).toBeVisible();
  });

  test(`carousel rotates automatically ${path.name}`, async ({ page }) => {
    await page.goto(path.url);
    await expect(
      page.getByRole("heading", { name: slides[0].title }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: slides[1].title }),
    ).toBeVisible({ timeout: 6500 });
  });

  test(`carousel controls rotate with keyboard ${path.name}`, async ({
    page,
  }) => {
    await page.goto(path.url);
    const next = page.getByRole("button", { name: "Next featured story" });
    await next.focus();
    await expect(next).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Story 2 of 4")).toBeVisible();
    // A keyboard visitor walks back past the slide's link to the previous
    // control, in the order the controls are drawn.
    await page.keyboard.press("Shift+Tab");
    // The slide's one link, whichever slide the rotation has reached.
    await expect(region(page).getByRole("link")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(
      page.getByRole("button", { name: "Previous featured story" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Story 4 of 4")).toBeVisible();
  });

  // axe cannot rate text over a photograph, so every piece of text on every
  // slide is rated here against the layer behind it: where that layer is the
  // translucent scrim, composited at its least opaque point over the worst
  // image colour for that text — white beneath light text, black beneath dark.
  test(`every word over a banner keeps AA contrast ${path.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(path.url);
    const pane = region(page);
    for (const slide of slides) {
      await expect(
        pane.getByRole("heading", { level: 1, name: slide.title }),
      ).toBeVisible();
      const texts = [
        pane.getByRole("heading", { level: 1 }),
        pane.getByText(slide.text, { exact: true }),
        pane.getByRole("link", { name: slide.link, exact: true }),
        pane.getByText(/^Story \d of 4$/),
        pane.getByRole("button", { name: "Previous featured story" }),
        pane.getByRole("button", { name: "Next featured story" }),
      ];
      for (const text of texts) {
        // llmlint: ignore[tests_mirror_real_usage] Contrast is a property of the painted styles a visitor sees, which only computed style exposes; the element is located by its accessible role or text.
        const painted = await text.evaluate((element) => {
          const style = getComputedStyle(element);
          // llmlint: ignore-block[e2e_uses_accessible_selectors] Walking up from the text to the first ancestor that paints a background is how a contrast check finds what the text is drawn on; those layers are presentational, with no role or name to select them by.
          let layer: Element | null = element;
          // The nearest ancestor that paints a background is what the text
          // sits on; the banner image is beneath all of them.
          while (layer) {
            const own = getComputedStyle(layer);
            if (own.backgroundImage !== "none")
              return { error: `${layer.className} paints a background image` };
            if (!/^rgba\(0, 0, 0, 0\)$|^transparent$/.test(own.backgroundColor))
              return {
                color: style.color,
                size: Number.parseFloat(style.fontSize),
                weight: Number(style.fontWeight),
                background: own.backgroundColor,
              };
            layer = layer.parentElement;
          }
          // llmlint: ignore-end[e2e_uses_accessible_selectors]
          return { error: "text sits on no background" };
        });
        if ("error" in painted) throw new Error(painted.error);
        const color = parseCssColor(painted.color);
        const background = parseCssColor(painted.background);
        // Light text loses most against a white patch of image, dark text
        // against a black one. A solid layer is never the scrim, so the
        // composite leaves it as it is; the scrim is one flat colour (no
        // background image, checked above), so any point of it is its least
        // opaque one.
        const worstImage = relativeLuminance(color) > 0.5 ? white : black;
        const behind = composite(background, worstImage);
        const ratio = contrastRatio(composite(color, behind), behind);
        expect(
          ratio,
          `${slide.title}: ${await text.textContent()} on ${painted.background}`,
        ).toBeGreaterThanOrEqual(
          requiredContrast(painted.size, painted.weight),
        );
      }
      await pane.getByRole("button", { name: "Next featured story" }).click();
    }
  });
}
