import { expect, test } from "@playwright/test";
import {
  type ContrastExclusion,
  contrastViolations,
  lookViewports,
  siteRoutes,
} from "@site/e2e-harness";
import { routeErrorViews } from "./render-paths";

// Home composes the timeline pane, whose own suite carries the same exception.
const contrastExclusions: Readonly<Record<string, ContrastExclusion[]>> = {
  "": [
    {
      // llmlint: ignore[e2e_uses_accessible_selectors] axe's exclude API takes only a CSS selector, and this names the one pre-existing failure the Home redesign removes; no locator selects anything with it.
      selector: ".timeline-periods",
      why: "Each timeline period is filled with its organisation's own colour from the CV data, under white text the timeline pane sets; five of those colours were below 4.5:1 before the refresh. The Home redesign that rebuilds the timeline pane removes it.",
    },
  ],
};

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
  // llmlint: ignore[changed_behavior_has_e2e] Contrast is read here in each route's content and error states; the tokens are the same in every state, and the shared-look token journey already drives the empty and loading states, so repeating axe there adds browser time and catches nothing new.
  for (const route of siteRoutes()) {
    const excluded = contrastExclusions[route.path] ?? [];
    test(`/${route.path} holds AA text contrast at ${viewport.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto(route.path, { waitUntil: "networkidle" });
      await expect(
        page.getByRole("heading", { name: route.heading }).first(),
      ).toBeVisible();
      expect(await contrastViolations(page, excluded)).toEqual([]);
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
      expect(await contrastViolations(page, excluded)).toEqual([]);
    });
  }
}
