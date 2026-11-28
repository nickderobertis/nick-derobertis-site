import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { homePanes, remoteContract, siteRoutes } from "@site/e2e-harness";
import {
  expectOnlyOfferedContactLinks,
  privacyProblems,
  refusedContactValues,
} from "./audit";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design (CLAUDE.md, Journeys): `shell:e2e` depends on `shell:prerender`, so
// every route and standalone remote below is the composed production artifact.

// The site offers Email, LinkedIn and GitHub and nothing else: no phone number
// and no postal address on any page, in either render path, at either width.

const viewports = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 375, height: 812 },
] as const;

const routes = siteRoutes();
const standalones = [
  remoteContract("home"),
  ...routes.flatMap(({ path }) => (path ? [remoteContract(path)] : [])),
  ...homePanes(),
];

const refused = refusedContactValues();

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

const fixtures = join(import.meta.dirname, "fixtures");
// A made-up contact record, read through the same reader as the real data, so
// these prove the journey refuses whatever street line and phone the data holds.
const synthetic = refusedContactValues(
  { cvData: ["cv-data"], siteContent: [] },
  fixtures,
);

test("the reader takes the street line and phone from contact fields, not an office", () => {
  expect(synthetic).toEqual({
    streets: ["100 Example Street"],
    phones: ["(202) 555-0147"],
  });
});

for (const [fixture, problem] of [
  ["tel-link", "renders a tel: link tel:+12025550199"],
  ["phone-number", "renders text shaped like a phone number"],
  ["street-line", "renders the contact street line in its text"],
  [
    "maps-link",
    "renders a link to a map service https://www.google.com/maps/search/?api=1&query=Springfield",
  ],
] as const)
  test(`the journey refuses a page with a ${fixture}`, async ({ page }) => {
    await page.setContent(
      readFileSync(join(fixtures, "pages", `${fixture}.html`), "utf8"),
    );
    expect(await privacyProblems(page, synthetic)).toContain(problem);
  });

test("the journey admits a page showing only a university's city and state", async ({
  page,
}) => {
  await page.setContent(
    readFileSync(join(fixtures, "pages", "university-location.html"), "utf8"),
  );
  await expect(page.getByRole("heading", { name: "University" })).toBeVisible();
  expect(await privacyProblems(page, synthetic)).toEqual([]);
});
