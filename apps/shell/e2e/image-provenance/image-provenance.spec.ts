import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { remoteContract, siteRoutes } from "@site/e2e-harness";
import {
  checkRendered,
  collectRendered,
  committedDerivativeHashes,
  type PaneRoots,
  type PendingEntry,
  type Rendered,
  readPending,
  recordImageResponses,
} from "./checker";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design (CLAUDE.md, Journeys): `shell:e2e` depends on `shell:prerender`,
// which composes the production artifact, and scripts/serve/serve-e2e.mjs
// serves those built bytes, so this spec drives what a visitor receives
// rather than a dev server.
// llmlint: ignore-file[expensive_tests_stay_behind_their_own_edge] The task
// places this journey in the shell's existing browser-journey project because
// it judges the host-composed routes, which only the shell renders; it adds
// about twenty seconds over the artifact shell:e2e already builds.
// llmlint: ignore-file[code_lands_in_the_domain_that_owns_it] Image
// provenance is a property of the composed page, judged where the shell
// composes every route and pane: the home-cards card-hero and home-contact
// glow exemptions are scoped to those panes' rendered roots inside the host's
// Home, which only the host-composed document has, and the pane identities
// come from @site/e2e-harness's remote contract rather than from either pane.
// Moving an exemption into its pane would split one site-wide refusal policy
// across owners that cannot see the composed page it is judged on.

// Every image a visitor is shown, on every route the shell composes, must be a
// derivative of an original the live site had. The derivatives are read from
// the tree, so an image an owner declares tomorrow needs no edit here; the
// stand-ins the redesign has still to replace are listed per route under
// pending/, and each list may only shrink.

// The route inventory is @site/e2e-harness's contract, joined there to the
// manifest the shell publishes; each route's pending list is named after it.
const routes = siteRoutes().map(({ path }) => ({
  path,
  pending: path === "" ? "home" : path,
}));

const viewports: ReadonlyArray<{
  name: string;
  width: number;
  height: number;
}> = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 375, height: 812 },
];

const derivatives = committedDerivativeHashes();

// llmlint: ignore-block[tests_mirror_real_usage] This journey proves image
// provenance: that every image each route renders is an original-derived file
// whose bytes hash to a committed derivative. A visitor sees the same picture
// whether it came from a derivative, a placeholder or another origin, so no
// user-facing assertion can observe it; the journey still navigates, clicks
// the carousel's own control and scrolls as a reader does, and reads every
// rendered image and response, which is what the claim is about.

/**
 * The element each named pane renders as its root inside Home. Home's host
 * composes its panes side by side (apps/home/src/page.tsx), so the deepest
 * element holding both panes' contract landmarks is that host's container,
 * and each pane's root is the child of it on the way to its landmark.
 */
async function homeRoots(page: Page): Promise<PaneRoots> {
  const panes: ReadonlyArray<keyof PaneRoots> = ["home-cards", "home-contact"];
  const landmarks = await Promise.all(
    panes.map(async (remote) => {
      const { role, name } = remoteContract(remote);
      const landmark = await page
        .getByRole(role, { name, exact: true })
        .elementHandle();
      if (!landmark) throw new Error(`Home rendered no ${remote} landmark`);
      return landmark;
    }),
  );
  const roots: PaneRoots = {};
  for (const [index, remote] of panes.entries()) {
    const own = landmarks[index];
    const other = landmarks[1 - index];
    if (!own || !other) throw new Error("Home rendered fewer than two panes");
    const root = await own.evaluateHandle((element, otherLandmark) => {
      let node: Element = element;
      while (node.parentElement && !node.parentElement.contains(otherLandmark))
        node = node.parentElement;
      return node;
    }, other);
    roots[remote] = root.asElement() ?? undefined;
  }
  return roots;
}

/** Scrolls to the end the way a reader does, so every lazy image loads. */
async function readToTheEnd(page: Page) {
  for (let step = 0; step < 60; step += 1) {
    const atEnd = await page.evaluate(
      () =>
        window.scrollY + window.innerHeight >= document.body.scrollHeight - 1,
    );
    if (atEnd) break;
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(75);
  }
  await page.waitForLoadState("networkidle");
  // llmlint: ignore[e2e_uses_accessible_selectors] This journey audits every rendered image, decorative ones included, so it waits on all of document.images, which no accessible locator can enumerate.
  await page.waitForFunction(() =>
    [...document.images].every((image) => image.complete),
  );
}

for (const viewport of viewports)
  for (const route of routes)
    test(`/${route.path} renders only derivatives of declared originals at ${viewport.width}x${viewport.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      const pending: PendingEntry[] = readPending(
        join(import.meta.dirname, "pending", `${route.pending}.json`),
      );
      const responses = recordImageResponses(page);
      await page.goto(route.path);
      await page.waitForLoadState("networkidle");
      const homeRoute = route.path === "";
      const rendered: Rendered[] = [];
      const collect = async () =>
        rendered.push(
          ...(await collectRendered(page, {
            pending,
            roots: homeRoute ? await homeRoots(page) : {},
          })),
        );

      if (homeRoute) {
        // Every slide the carousel shows, each through its own control.
        const carousel = page.getByRole("region", { name: "Featured work" });
        const first = await carousel
          .getByRole("heading", { level: 1 })
          .textContent();
        for (let slide = 0; slide < 12; slide += 1) {
          await collect();
          await carousel
            .getByRole("button", { name: "Next featured story" })
            .click();
          await page.waitForLoadState("networkidle");
          if (
            (await carousel
              .getByRole("heading", { level: 1 })
              .textContent()) === first
          )
            break;
        }
      }
      await readToTheEnd(page);
      await collect();

      const failures = await checkRendered({
        page,
        route: `/${route.path} at ${viewport.width}x${viewport.height}`,
        rendered,
        responses,
        derivatives,
        pending,
        homeRoute,
      });
      expect([...new Set(failures)]).toEqual([]);
    });
// llmlint: ignore-end[tests_mirror_real_usage]
