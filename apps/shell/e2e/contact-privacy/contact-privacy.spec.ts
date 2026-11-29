import { expect, test } from "@playwright/test";
import {
  lookViewports,
  privacyProblems,
  refusedContactValues,
  siteRoutes,
} from "@site/e2e-harness";
import { expectOnlyOfferedContactLinks } from "./audit";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design (CLAUDE.md, Journeys): `shell:e2e` depends on `shell:prerender`, so
// every route below is the composed production artifact.

// The site offers Email, LinkedIn and GitHub and nothing else: no phone number
// and no postal address on any host-composed route, at either width. Each
// remote's own standalone document is held to the same rule by that remote's
// e2e target, through standaloneLookTests.

const routes = siteRoutes();

const refused = refusedContactValues(
  {
    // The vendored CV data, and the site's own content the header, footer and
    // Home panes render.
    cvData: ["libs/data-access-core/vendor/codegen"],
    siteContent: [
      "libs/data-access-home/src",
      "libs/data-access-core/src",
      "libs/layout/src",
    ],
  },
  process.cwd(),
);

for (const viewport of lookViewports) {
  // llmlint: ignore[changed_behavior_has_e2e] The header and footer this reads are the same in every route state, and the shared-look token journey already drives each route's empty, loading and error states; repeating the contact audit per state adds browser time and catches nothing new.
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
}
