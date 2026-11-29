import { expect, test } from "@playwright/test";
import {
  contrastViolations,
  lookViewports,
  siteRoutes,
} from "@site/e2e-harness";
import { routeErrorViews } from "./render-paths";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design (CLAUDE.md, Journeys): `shell:e2e` depends on `shell:prerender`, so
// every route below is the composed production artifact a visitor receives.

// Every page's text holds WCAG AA contrast under the refreshed tokens, read by
// axe's colour-contrast rule over the whole page at a desktop and a phone
// width: each route host-composed, in its content and its error state. Each
// remote's own standalone document is held to the same rule by that remote's
// e2e target, through standaloneLookTests.

for (const viewport of lookViewports) {
  for (const route of siteRoutes()) {
    test(`/${route.path} holds AA text contrast at ${viewport.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto(route.path, { waitUntil: "networkidle" });
      await expect(
        page.getByRole("heading", { name: route.heading }).first(),
      ).toBeVisible();
      expect(await contrastViolations(page)).toEqual([]);
    });

    const error = routeErrorViews[route.path];
    test(`/${route.path} holds AA text contrast in its error state at ${viewport.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto(`${route.path}?${error.query}`, {
        waitUntil: "networkidle",
      });
      await expect(page.getByText(error.text).first()).toBeVisible();
      expect(await contrastViolations(page)).toEqual([]);
    });
  }
}
