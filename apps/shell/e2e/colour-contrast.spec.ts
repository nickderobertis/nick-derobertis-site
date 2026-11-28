import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { siteRoutes } from "@site/e2e-harness";
import { routeErrorViews, standaloneRemotes } from "./render-paths";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design (CLAUDE.md, Journeys): `shell:e2e` depends on `shell:prerender`, so
// every route below is the composed production artifact a visitor receives.

// Every page's text holds WCAG AA contrast under the refreshed tokens, read by
// axe's colour-contrast rule over the whole page at a desktop and a phone
// width: each route host-composed, in its content and its error state, and
// each remote's own deployed standalone document.

/**
 * Selectors axe skips: each is a contrast failure that already existed before
 * the refreshed look, lives only in a remote page's own CSS, and is removed by
 * the Home or route redesign that rebuilds that pane. Nothing else is skipped.
 */
export const preexistingContrastFailures: ReadonlyArray<{
  selector: string;
  why: string;
}> = [
  {
    // llmlint: ignore[e2e_uses_accessible_selectors] axe's exclude API takes only a CSS selector, and this names the one pre-existing failure the routes redesign removes; no locator selects anything with it.
    selector: ".timeline-periods",
    why: "Each timeline period is filled with its organisation's own colour from the CV data, under white text the timeline pane sets; five of those colours were below 4.5:1 before the refresh. The Home redesign that rebuilds the timeline pane removes it.",
  },
];

const viewports: ReadonlyArray<{
  name: string;
  width: number;
  height: number;
}> = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 375, height: 812 },
];

async function contrastViolations(page: Page) {
  let axe = new AxeBuilder({ page })
    .withTags(["wcag2aa"])
    .withRules(["color-contrast"]);
  for (const { selector } of preexistingContrastFailures)
    axe = axe.exclude(selector);
  const { violations } = await axe.analyze();
  return violations.flatMap(({ nodes }) =>
    nodes.map(({ target, failureSummary }) => ({
      target: target.join(" "),
      failure: failureSummary?.split("\n").at(-1)?.trim(),
    })),
  );
}

for (const viewport of viewports) {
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

  for (const remote of standaloneRemotes())
    test(`${remote.standalone} holds AA text contrast at ${viewport.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto(remote.standalone, { waitUntil: "networkidle" });
      await expect(
        page.getByRole(remote.role, { name: remote.name }).first(),
      ).toBeVisible();
      expect(await contrastViolations(page)).toEqual([]);
    });
}
