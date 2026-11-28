import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { type Browser, expect, test } from "@playwright/test";
import { composedArtifactRoot } from "@site/build-config/composed-artifact";
import { parseImageManifest } from "@site/image-manifest";
import { committedDerivativeHashes } from "./image-provenance/checker";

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

// The prerender build has to resolve an image a page imports to the URL the
// client build emitted it at, or the document a visitor first receives would
// name images that are not there and hydration would swap them. And nothing on
// the way to the artifact may re-encode what the pipeline committed.

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

// llmlint: ignore-block[tests_mirror_real_usage] These tests prove image
// provenance: that the prerendered document names the same original-derived
// files the hydrated page renders and that each resolves to a committed
// derivative's bytes, and that nothing on the way to the artifact re-encodes
// an image. A visitor sees the same picture whichever URL or encoding served
// it, so no user-facing assertion can observe either claim; each navigation
// is still a real one against the composed artifact.
/** The hero `<picture>`'s URLs, as the document renders them. */
async function heroUrls(browser: Browser, javaScriptEnabled: boolean) {
  const context = await browser.newContext({ javaScriptEnabled });
  const page = await context.newPage();
  await page.goto(new URL("research", test.info().project.use.baseURL).href);
  if (javaScriptEnabled) await page.waitForLoadState("networkidle");
  const picture = page.locator(".research-hero picture");
  await expect(picture).toBeAttached();
  const urls = await picture.evaluate((element) => ({
    sources: [...element.querySelectorAll("source")].map((source) => ({
      type: source.getAttribute("type"),
      srcset: source.getAttribute("srcset"),
    })),
    src: element.querySelector("img")?.getAttribute("src"),
  }));
  await context.close();
  return urls;
}

test("research's prerendered hero names the same derivative URLs the hydrated page renders", async ({
  browser,
  request,
}) => {
  const prerendered = await heroUrls(browser, false);
  const hydrated = await heroUrls(browser, true);
  expect(prerendered.sources.map(({ type }) => type)).toEqual([
    "image/avif",
    "image/webp",
  ]);
  expect(prerendered).toEqual(hydrated);

  const derivatives = committedDerivativeHashes();
  const urls = [
    ...prerendered.sources.flatMap(({ srcset }) =>
      (srcset ?? "")
        .split(",")
        .map((candidate) => candidate.trim().split(/\s+/)[0]),
    ),
    prerendered.src,
  ];
  expect(urls).toHaveLength(7);
  for (const url of urls) {
    expect(url).toMatch(/^\/[a-z0-9-]+\/remotes\/research\/research-banner-/);
    const response = await request.get(
      new URL(`${url}`, test.info().project.use.baseURL).href,
    );
    expect(response.ok(), `${url}`).toBe(true);
    expect(derivatives.has(sha256(await response.body())), `${url}`).toBe(true);
  }
});

// The claim here is about the artifact itself, so this reads every image file
// shell:prerender wrote, including any no page currently requests, which no
// visitor-driven request could reach. What a visitor is served is driven
// through the browser by the test above and by the image-provenance journey.
test("every image in the composed artifact is byte-identical to a committed derivative or original", () => {
  const committed = committedDerivativeHashes();
  for (const parent of ["apps", "libs"])
    for (const project of readdirSync(parent)) {
      const assets = join(parent, project, "src/assets");
      const manifest = join(assets, "images.json");
      if (!existsSync(manifest)) continue;
      const images = parseImageManifest(
        readFileSync(manifest, "utf8"),
        manifest,
      );
      for (const { original } of images)
        committed.add(sha256(readFileSync(join(assets, original))));
    }
  const images = readdirSync(composedArtifactRoot, {
    recursive: true,
    withFileTypes: true,
  })
    .filter(
      (entry) =>
        entry.isFile() &&
        /\.(?:avif|webp|jpe?g|png|svg|gif|ico)$/i.test(entry.name),
    )
    .map((entry) => join(entry.parentPath, entry.name));
  // research's banner is in the artifact, so this is not vacuously true.
  expect(images.some((image) => /research-banner-1920\./.test(image))).toBe(
    true,
  );
  const reencoded = images.filter(
    (image) => !committed.has(sha256(readFileSync(image))),
  );
  expect(reencoded.map((image) => relative(".", image))).toEqual([]);
});
// llmlint: ignore-end[tests_mirror_real_usage]
