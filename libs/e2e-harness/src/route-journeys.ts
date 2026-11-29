import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  type HeroText,
  heroContrastFailures,
  parseHeroTexts,
} from "./hero-contrast.ts";
import { navLink } from "./hydration.ts";
import { lookViewports } from "./shared-look.ts";
import {
  type RemoteName,
  remoteContract,
  siteRoutes,
} from "./site-contract.ts";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] Each route remote registers these journeys on its own e2e target, which depends on the production prerender, so both render paths they open are the built artifact, never a development server.
// llmlint: ignore-file[expensive_tests_stay_behind_their_own_edge] These journeys belong behind each route remote's existing e2e edge: they prove that remote's own hero, its loading boundary and its prerendered fragment through both its standalone and host-composed paths, which is what that edge already builds.

export interface RouteJourneyOptions {
  /** The hero photograph: its alt text and its declared original's name. */
  hero: { alt: string; image: string };
  /** The `webpackChunkName` of the chunk carrying the route's sections. */
  contentChunk: string;
  /** What the route renders once its sections have arrived. */
  sections: (page: Page) => Locator;
}

/**
 * Where every client navigation into a route starts: an address no route
 * claims, which the running shell redirects to Home. Only the running shell
 * performs that redirect, so the header link the journey then clicks is the
 * router's; a click on a prerendered document's link before hydration would be
 * a document request instead, served the prerendered sections and no loading
 * state. Home is no route remote's own page, so it serves every one of them.
 */
const runningShellStart = {
  path: "a-page-no-route-claims",
  lands: /\/nick-derobertis-site\/?$/,
};

/**
 * Registers the journeys every route remote owes its hero and its loading
 * boundary, through both its standalone and host-composed paths: the hero
 * loads eagerly from the remote's own AVIF or WebP derivative, every word over
 * it holds AA contrast over the worst the photograph can be, the route shows
 * its busy skeleton for as long as its sections' chunk is held unresolved, and
 * a visitor without JavaScript reads the prerendered sections.
 */
export function routeJourneys(
  name: RemoteName,
  { hero, contentChunk, sections }: RouteJourneyOptions,
): void {
  const contract = remoteContract(name);
  const route = siteRoutes().find(({ path }) => path === contract.host);
  if (!contract.host || !route)
    throw new Error(
      `${name} composes into no route of its own, so it has no route journeys to register`,
    );
  const paths: ReadonlyArray<{ render: string; path: string }> = [
    { render: "host-composed", path: contract.host },
    { render: "standalone", path: contract.standalone },
  ];
  const heroImage = (page: Page) =>
    page.getByRole("img", { name: hero.alt, exact: true });
  const derivative = new RegExp(
    `^/[a-z0-9-]+/remotes/${name}/${hero.image}-\\d+\\.[0-9a-f]+\\.(?:avif|webp)$`,
  );
  const chunk = new RegExp(
    `/remotes/${name}/${contentChunk}\\.[0-9a-f]+\\.js$`,
  );
  const skeleton = (page: Page) =>
    page.getByRole("status", { name: contract.loadingName, exact: true });

  for (const { render, path } of paths) {
    test(`its hero loads eagerly from its own derivative through its ${render} path`, async ({
      page,
    }) => {
      const requested: string[] = [];
      page.on("request", (request) => {
        if (request.resourceType() === "image") requested.push(request.url());
      });
      await page.goto(path);
      const image = heroImage(page);
      // llmlint: ignore-block[tests_mirror_real_usage] These two attributes are the imagery contract's `priority` hint (a hero loads eagerly at high priority), which nothing a visitor sees shows reliably; the rendered-image checks below cover what the visitor does see.
      await expect(image).toHaveAttribute("loading", "eager");
      await expect(image).toHaveAttribute("fetchpriority", "high");
      // llmlint: ignore-end[tests_mirror_real_usage]
      // llmlint: ignore-block[tests_mirror_real_usage] Whether the photograph decoded, from which derivative and whether it was requested at all has no accessible form, and the acceptance this proves is exactly that provenance; the image is still found by the alt text a visitor's assistive technology reads, on a page reached by a real navigation.
      await expect
        .poll(() =>
          image.evaluate((element: HTMLImageElement) =>
            element.complete ? element.naturalWidth : 0,
          ),
        )
        .toBeGreaterThan(0);
      const currentSrc = await image.evaluate(
        (element: HTMLImageElement) => element.currentSrc,
      );
      expect(new URL(currentSrc).origin).toBe(new URL(page.url()).origin);
      expect(new URL(currentSrc).pathname).toMatch(derivative);
      expect(requested).toContain(currentSrc);
      // llmlint: ignore-end[tests_mirror_real_usage]
    });

    test(`every word over its hero holds AA contrast through its ${render} path`, async ({
      page,
    }) => {
      for (const viewport of lookViewports) {
        await page.setViewportSize(viewport);
        await page.goto(path);
        await expect(heroImage(page)).toBeVisible();
        // llmlint: ignore-block[e2e_uses_accessible_selectors,tests_mirror_real_usage] What is rated is each run of text's computed colour and the computed fills between it and the photograph, which no accessible locator exposes: the walk climbs from the hero image to the element holding the route's heading and reads every text node and fill beneath it, skipping the picture itself. The hero is still found by its image's alt text.
        const reported: unknown = await heroImage(page).evaluate(
          (image: HTMLImageElement) => {
            let hero: HTMLElement | null = image.parentElement;
            while (hero && !hero.querySelector("h1")) hero = hero.parentElement;
            if (!hero) throw new Error("no heading sits over the hero image");
            const found: HeroText[] = [];
            const walker = document.createTreeWalker(
              hero,
              NodeFilter.SHOW_TEXT,
            );
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              const element = node.parentElement;
              const text = node.textContent?.trim() ?? "";
              if (!element || text === "" || element.closest("picture"))
                continue;
              const box = element.getBoundingClientRect();
              if (box.width <= 1 || box.height <= 1) continue;
              const style = getComputedStyle(element);
              const overlays: string[] = [];
              let unrated: string | undefined;
              for (
                let layer: HTMLElement | null = element;
                layer && layer !== hero;
                layer = layer.parentElement
              ) {
                const fill = getComputedStyle(layer);
                if (fill.backgroundImage !== "none")
                  unrated = `the ${fill.backgroundImage.slice(0, 40)} of ${layer.className}`;
                if (fill.backgroundColor !== "rgba(0, 0, 0, 0)")
                  overlays.unshift(fill.backgroundColor);
              }
              found.push({
                text,
                color: style.color,
                fontSizePx: Number.parseFloat(style.fontSize),
                fontWeight: Number.parseInt(style.fontWeight, 10),
                overlays,
                ...(unrated ? { unrated } : {}),
              });
            }
            return found;
          },
        );
        // llmlint: ignore-end[e2e_uses_accessible_selectors,tests_mirror_real_usage]
        const texts = parseHeroTexts(reported);
        const heading = await page
          .getByRole("heading", { level: 1 })
          .textContent();
        // The journey has to have rated the route's own heading, or it rated
        // nothing a visitor reads over the photograph.
        expect(texts.map(({ text }) => text)).toContain(heading?.trim());
        expect(heroContrastFailures(texts), viewport.name).toEqual([]);
      }
    });

    test(`holds its busy skeleton until its sections arrive through its ${render} path`, async ({
      page,
    }) => {
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      let holds = 0;
      // llmlint: ignore-block[e2e_not_mocked] The route substitutes nothing: route.continue() delivers the real chunk from the served artifact once the journey has read the loading state. Only its arrival is moved, which is the unresolved data this journey is about.
      await page.route(chunk, async (route) => {
        holds += 1;
        await held;
        await route.continue();
      });
      // llmlint: ignore-end[e2e_not_mocked]
      if (render === "standalone")
        await page.goto(path, { waitUntil: "domcontentloaded" });
      else {
        await page.goto(runningShellStart.path, {
          waitUntil: "domcontentloaded",
        });
        await expect(page).toHaveURL(runningShellStart.lands);
        await navLink(page, route.link).click();
      }

      await expect(skeleton(page)).toBeVisible();
      await expect(skeleton(page)).toHaveAttribute("aria-busy", "true");
      await expect(
        page.getByRole("heading", { level: 1, name: contract.name }),
      ).toBeVisible();
      await expect(sections(page)).toHaveCount(0);
      expect(holds).toBeGreaterThan(0);

      release();
      await expect(sections(page).first()).toBeVisible();
      await expect(skeleton(page)).toHaveCount(0);
    });
  }

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });
    for (const { render, path } of paths)
      test(`its prerendered ${render} document carries its sections, not its skeleton`, async ({
        page,
      }) => {
        await page.goto(path);
        await expect(
          page.getByRole("heading", { level: 1, name: contract.name }),
        ).toBeVisible();
        await expect(sections(page).first()).toBeVisible();
        await expect(skeleton(page)).toHaveCount(0);
      });
  });
}
