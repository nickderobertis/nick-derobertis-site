import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, type Page, type Request, test } from "@playwright/test";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design (CLAUDE.md, Journeys): `shell:e2e` depends on `shell:prerender`,
// which composes the production artifact, and scripts/serve/serve-e2e.mjs
// serves those built bytes, so this spec drives what a visitor receives
// rather than a dev server.
// llmlint: ignore-file[expensive_tests_stay_behind_their_own_edge] The task
// that adds this spec places it in the shell's existing browser-journey
// project on purpose: what it proves (the host-composed hero's derivative
// selection, the composed artifact's prerendered images) exists only in the
// composed shell, and a research-only project could not open that document.
// Its cases add about five seconds over the artifact shell:e2e already builds.
// llmlint: ignore-file[e2e_uses_accessible_selectors] The research hero is
// decorative (alt=""), so it is deliberately absent from the accessibility
// tree and no role or text locator can reach it; and what these assertions
// read — the <picture>'s <source> types and srcsets, the <img>'s currentSrc
// and box — are markup and layout with no accessible form. Locating it by its
// hero container is the only stable handle a decorative image has.

// The research hero is the first image rendered through ResponsiveImage, so it
// is where a wrong srcset, sizes or source order would show: the browser would
// fetch the fallback, a WebP or the wrong width. The width it should fetch is
// computed here from what the page rendered, never written down.

const heroImage = ".research-hero img";
const banner = /\/research-banner-\d+\.[0-9a-f]+\.(?:avif|webp|jpg)$/;

/** The sha256 of every derivative research's research-banner module records. */
const researchDerivatives = new Set(
  [
    ...readFileSync(
      "apps/research/src/assets/optimized/research-banner.ts",
      "utf8",
    ).matchAll(/^\/\/ derivative \S+ sha256 ([0-9a-f]{64})$/gm),
  ].map(([, hash]) => hash),
);

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * What the srcset rule picks for the rendered hero: the smallest AVIF width at
 * least the slot's CSS width times the device pixel ratio, else the largest.
 * The slot is the hero `<img>`'s own `sizes`, resolved in this page.
 */
async function expectedDerivative(page: Page) {
  return page.locator(heroImage).evaluate((image: HTMLImageElement) => {
    const avif = image.parentElement?.querySelector<HTMLSourceElement>(
      'source[type="image/avif"]',
    );
    if (!avif) throw new Error("the hero renders no AVIF source");
    const candidates = avif.srcset
      .split(",")
      .map((candidate) => {
        const [url = "", descriptor = ""] = candidate.trim().split(/\s+/);
        return {
          url: new URL(url, document.baseURI).href,
          width: Number.parseInt(descriptor, 10),
        };
      })
      .sort((a, b) => a.width - b.width);
    // A sizes list is "(condition) length, ..., length": the first whose
    // condition matches, or the last, unconditioned, one.
    const slotLength =
      image.sizes
        .split(",")
        .map((item) => item.trim())
        .find((item) => {
          const condition = /^(\(.*\))\s+\S+$/.exec(item)?.[1];
          return !condition || matchMedia(condition).matches;
        })
        ?.replace(/^\(.*\)\s+/, "") ?? "100vw";
    const probe = document.createElement("div");
    probe.style.width = slotLength;
    document.body.append(probe);
    const slot = probe.getBoundingClientRect().width;
    probe.remove();
    const wanted = slot * devicePixelRatio;
    const chosen =
      candidates.find((candidate) => candidate.width >= wanted) ??
      candidates.at(-1);
    if (!chosen) throw new Error("the hero's AVIF source lists no widths");
    return { ...chosen, slot, devicePixelRatio, currentSrc: image.currentSrc };
  });
}

async function loadedHero(page: Page) {
  await expect
    .poll(() =>
      page
        .locator(heroImage)
        .evaluate(
          (image: HTMLImageElement) => image.complete && image.naturalWidth > 0,
        ),
    )
    .toBe(true);
}

const cases: ReadonlyArray<{
  width: number;
  height: number;
  deviceScaleFactor: number;
}> = [
  { width: 375, height: 812, deviceScaleFactor: 1 },
  { width: 375, height: 812, deviceScaleFactor: 2 },
  { width: 1280, height: 800, deviceScaleFactor: 1 },
  { width: 1920, height: 1080, deviceScaleFactor: 1 },
];

// llmlint: ignore-block[tests_mirror_real_usage] These two tests prove which original-derived
// image file the browser chose from the hero's srcset and sizes, and that its bytes trace back to
// the recovered original; a visitor sees the same picture whichever derivative was fetched, so no
// user-facing assertion can observe either. Each still drives a real navigation of the composed site.
for (const { width, height, deviceScaleFactor } of cases)
  test.describe(`the research hero at ${width}x${height} and DPR ${deviceScaleFactor}`, () => {
    // Each case is a fresh browser context, so no derivative an earlier case
    // fetched can be what this one's browser picks from its cache.
    test.use({ viewport: { width, height }, deviceScaleFactor });

    test("fetches the one AVIF derivative its srcset and sizes select, at that pixel width", async ({
      page,
    }) => {
      const requests: Request[] = [];
      page.on("request", (request) => {
        if (request.resourceType() === "image" && banner.test(request.url()))
          requests.push(request);
      });
      await page.goto("research");
      await loadedHero(page);
      const expected = await expectedDerivative(page);
      expect(expected.devicePixelRatio).toBe(deviceScaleFactor);
      expect(expected.currentSrc).toBe(expected.url);
      // The URL is read from the rendered page, so its origin is held to the
      // page's own before the test fetches it.
      expect(new URL(expected.url).origin).toBe(new URL(page.url()).origin);
      expect(expected.url).toMatch(
        new RegExp(`/research-banner-${expected.width}\\.[0-9a-f]+\\.avif$`),
      );
      expect(requests.map((request) => request.url())).toEqual([expected.url]);
      const response = await requests[0]?.response();
      expect(response?.headers()["content-type"]).toBe("image/avif");

      // naturalWidth is density-corrected for a w-descriptor srcset, so the
      // fetched bytes are decoded to read the pixel width they really carry.
      const decodedWidth = await page.evaluate(async (url) => {
        const bitmap = await createImageBitmap(await (await fetch(url)).blob());
        return bitmap.width;
      }, expected.url);
      expect(decodedWidth).toBe(expected.width);
    });
  });

const renderPaths: ReadonlyArray<{ name: string; url: string }> = [
  { name: "standalone", url: "remotes/research/" },
  { name: "host-composed", url: "research" },
];
for (const path of renderPaths)
  test(`the research hero loads the research remote's own derivative bytes ${path.name}`, async ({
    page,
  }) => {
    const foreignImages: string[] = [];
    page.on("request", (request) => {
      if (
        request.resourceType() === "image" &&
        new URL(request.url()).origin !== new URL(page.url()).origin
      )
        foreignImages.push(request.url());
    });
    await page.goto(path.url);
    await loadedHero(page);
    const currentSrc = await page
      .locator(heroImage)
      .evaluate((image: HTMLImageElement) => image.currentSrc);
    // currentSrc is read from the rendered page, so its origin is held to the
    // page's own before the test fetches it.
    expect(new URL(currentSrc).origin).toBe(new URL(page.url()).origin);
    expect(new URL(currentSrc).pathname).toMatch(
      /^\/[a-z0-9-]+\/remotes\/research\/research-banner-\d+\.[0-9a-f]+\.avif$/,
    );
    const bytes = await (await page.request.get(currentSrc)).body();
    expect(researchDerivatives.has(sha256(bytes))).toBe(true);
    expect(foreignImages).toEqual([]);
  });
// llmlint: ignore-end[tests_mirror_real_usage]

test.describe("the research hero's layout", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("is reserved from the banner's aspect ratio before its bytes arrive, and does not shift when they do", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.layoutShifts = [];
      new PerformanceObserver((list) => {
        // Observed with type "layout-shift", so every entry is one.
        window.layoutShifts.push(...(list.getEntries() as LayoutShift[]));
      }).observe({ type: "layout-shift", buffered: true });
    });
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    // llmlint: ignore-block[e2e_not_mocked] The acceptance criterion this
    // journey proves is layout "with the hero image's response held back":
    // the route substitutes nothing, and route.continue() delivers the real
    // derivative bytes from the served artifact once the reserved box has
    // been measured. Only the arrival time is moved.
    await page.route(banner, async (route) => {
      await held;
      await route.continue();
    });
    // llmlint: ignore-end[e2e_not_mocked]
    // The held hero is eager, so the load event waits on it: the document's
    // own markup is all this navigation waits for.
    await page.goto("research", { waitUntil: "domcontentloaded" });
    const image = page.locator(heroImage);
    await expect(image).toBeAttached();
    const before = await image.evaluate((element: HTMLImageElement) => ({
      complete: element.complete && element.naturalWidth > 0,
      width: element.getBoundingClientRect().width,
      height: element.getBoundingClientRect().height,
      ratio: element.height / element.width,
      hero: element.closest(".research-hero")?.getBoundingClientRect().height,
    }));
    expect(before.complete).toBe(false);
    expect(
      Math.abs(before.height - before.width * before.ratio),
    ).toBeLessThanOrEqual(1);

    release();
    await loadedHero(page);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    const after = await image.evaluate((element: HTMLImageElement) => {
      const picture = element.closest("picture");
      const shifts = window.layoutShifts;
      return {
        height: element.getBoundingClientRect().height,
        hero: element.closest(".research-hero")?.getBoundingClientRect().height,
        attributed: shifts.filter((shift) =>
          shift.sources.some(
            (source) =>
              source.node === element ||
              source.node === picture ||
              (source.node && picture?.contains(source.node)),
          ),
        ).length,
      };
    });
    expect(after.height).toBe(before.height);
    expect(after.hero).toBe(before.hero);
    expect(after.attributed).toBe(0);
  });
});

/** Chromium's layout-shift entry, which TypeScript's DOM library does not declare. */
interface LayoutShift extends PerformanceEntry {
  sources: ReadonlyArray<{ node: Node | null }>;
}

declare global {
  interface Window {
    /** Every layout shift the page recorded, from before its first paint. */
    layoutShifts: LayoutShift[];
  }
}
