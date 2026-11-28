import { expect, test } from "@playwright/test";
import {
  refusedContactValues,
  siteContactSources,
  siteRoutes,
} from "@site/e2e-harness";
import { standaloneRemotes } from "../render-paths";
import { expectOnlyOfferedContactLinks, privacyProblems } from "./audit";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design (CLAUDE.md, Journeys): `shell:e2e` depends on `shell:prerender`, so
// every route and standalone remote below is the composed production artifact.

// The site offers Email, LinkedIn and GitHub and nothing else: no phone number
// and no postal address on any page, in either render path, at either width.

const viewports: ReadonlyArray<{
  name: string;
  width: number;
  height: number;
}> = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 375, height: 812 },
];

const routes = siteRoutes();
const standalones = standaloneRemotes();

const refused = refusedContactValues(siteContactSources, process.cwd());

for (const viewport of viewports) {
  for (const route of routes)
    test(`/${route.path} host-composed at ${viewport.name} offers only Email, LinkedIn and GitHub and no phone or address`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto(route.path, { waitUntil: "networkidle" });
      await expect(
        page.getByRole("heading", { name: route.heading }).first(),
      ).toBeVisible();
      await expectOnlyOfferedContactLinks(page);
      expect(await privacyProblems(page, refused)).toEqual([]);
    });

  for (const remote of standalones)
    test(`${remote.standalone} at ${viewport.name} renders no phone or address`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto(remote.standalone, { waitUntil: "networkidle" });
      await expect(
        page.getByRole(remote.role, { name: remote.name }).first(),
      ).toBeVisible();
      expect(await privacyProblems(page, refused)).toEqual([]);
    });
}
