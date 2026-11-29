import { expect, type Page, test } from "@playwright/test";

const renderPaths = [
  { name: "host-composed", url: "" },
  { name: "standalone remote", url: "remotes/timeline/" },
] as const;

const timelineRows = [
  "Ph.D. in Business Administration - Finance and Real Estate at University of Florida, 2014-08-15 to 2021-05-15",
  "Master of Science in Business, Concentration in Finance at Virginia Commonwealth University, 2013-08-15 to 2014-05-15",
  "Bachelor of Science in Business, Concentration in Finance at Virginia Commonwealth University, 2010-08-15 to 2013-05-15",
  "Co-Founder and Chief Technology Officer at Spendoso, LLC, 2022-08-01 to present",
  "Lead Product Manager and Engineer at Stealth Mode Startup, 2022-11-25 to present",
  "Staff Software Engineer at Carbon Health Technologies, 2022-09-01 to present",
  "Co-Founder and Chief Technology Officer at Claimfound, Inc., 2016-08-15 to 2022-12-31",
  "Senior Software Engineer at Carbon Health Technologies, 2021-04-12 to 2022-08-31",
  "Tutor at Parliament Tutors, 2017-09-01 to 2021-04-12",
  "Managing Partner at CNC Partners, 2013-05-15 to 2014-08-15",
  "Portfolio Analyst, Portfolio Management at Eastern Virginia Bankshares, 2012-08-15 to 2013-08-15",
  "Credit Risk Intern, Banking Supervision & Regulation at Federal Reserve Board of Governors, 2011-05-15 to 2011-08-15",
  "Graduate Assistant at University of Florida, 2014-08-15 to 2021-05-31",
  "Graduate Assistant at Virginia Commonwealth University, 2013-09-01 to 2014-08-15",
] as const;

const timelineColors = [
  [timelineRows[0], "rgb(177, 58, 69)"],
  [timelineRows[1], "rgb(169, 0, 38)"],
  [timelineRows[2], "rgb(169, 79, 200)"],
  [timelineRows[3], "rgb(127, 17, 12)"],
  [timelineRows[4], "rgb(40, 52, 74)"],
  [timelineRows[5], "rgb(187, 165, 237)"],
  [timelineRows[6], "rgb(139, 16, 16)"],
  [timelineRows[7], "rgb(172, 116, 16)"],
  [timelineRows[8], "rgb(192, 85, 169)"],
  [timelineRows[9], "rgb(239, 62, 102)"],
  [timelineRows[10], "rgb(22, 60, 138)"],
  [timelineRows[11], "rgb(255, 183, 227)"],
  [timelineRows[12], "rgb(221, 52, 52)"],
  [timelineRows[13], "rgb(221, 52, 52)"],
] as const;

async function openTimeline(page: Page, url: string, state?: string) {
  await page.goto(state ? `${url}?timeline-state=${state}` : url);
}

for (const renderPath of renderPaths) {
  test(`${renderPath.name} renders the complete timeline from CV data`, async ({
    page,
  }) => {
    await openTimeline(page, renderPath.url);
    await expect(
      page.getByRole("heading", { name: "Educated and Experienced" }),
    ).toBeVisible();
    await expect(
      page.getByLabel("Education and employment by year"),
    ).toBeVisible();
    for (const row of timelineRows)
      await expect(page.getByLabel(row, { exact: true })).toBeAttached();
    await expect(page.getByLabel(/ at /)).toHaveCount(timelineRows.length);
    for (const [row, color] of timelineColors)
      await expect(page.getByLabel(row, { exact: true })).toHaveCSS(
        "background-color",
        color,
      );
  });

  test(`${renderPath.name} filters education`, async ({ page }) => {
    await openTimeline(page, renderPath.url);
    await page.getByRole("checkbox", { name: "Employment" }).uncheck();
    await expect(
      page.getByLabel(/Ph.D. in Business Administration/),
    ).toBeVisible();
    await expect(page.getByLabel(/Staff Software Engineer/)).toHaveCount(0);
    await expect(page.getByLabel(/Graduate Assistant/)).toHaveCount(0);
  });

  test(`${renderPath.name} filters professional and academic employment`, async ({
    page,
  }) => {
    await openTimeline(page, renderPath.url);
    await page.getByRole("checkbox", { name: "Education" }).uncheck();
    await expect(page.getByLabel(/Staff Software Engineer/)).toBeVisible();
    await expect(
      page.getByLabel(/Graduate Assistant at University of Florida/),
    ).toBeVisible();
    await expect(
      page.getByLabel(/Ph.D. in Business Administration/),
    ).toHaveCount(0);
  });

  test(`${renderPath.name} reports no matching filter results`, async ({
    page,
  }) => {
    await openTimeline(page, renderPath.url);
    await page.getByRole("checkbox", { name: "Employment" }).uncheck();
    await page.getByRole("checkbox", { name: "Education" }).uncheck();
    await expect(page.getByRole("status")).toHaveText(
      "No timeline entries match the selected filters.",
    );
  });

  for (const state of ["empty", "loading", "error"] as const) {
    test(`${renderPath.name} presents its ${state} state`, async ({ page }) => {
      await openTimeline(page, renderPath.url, state);
      if (state === "loading") {
        await expect(
          page.getByRole("status", { name: "Loading timeline", exact: true }),
        ).toBeVisible();
        return;
      }
      const expected =
        state === "empty"
          ? "No education or employment entries are available."
          : "Timeline unavailable";
      const role = state === "error" ? "alert" : "status";
      await expect(
        page.getByRole(role).filter({ hasText: expected }),
      ).toBeVisible();
    });
  }

  test(`${renderPath.name} rejects an invalid timeline state`, async ({
    page,
  }) => {
    await openTimeline(page, renderPath.url, "not-a-timeline-state");
    await expect(
      page.getByLabel("Education and employment by year"),
    ).toBeVisible();
  });

  test(`${renderPath.name} uses compact labels at a mobile viewport`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openTimeline(page, renderPath.url);
    await expect(page.getByText("UF", { exact: true })).toBeVisible();
    await expect(page.getByText("Ph.D.", { exact: true })).toBeVisible();
    const card = page.getByRole("region", { name: "Timeline visualization" });
    const box = await card.boundingBox();
    expect(box?.width).toBeLessThanOrEqual(375);
  });
}

// The shared font stack falls back to whatever system font a visitor's host
// resolves, and some set wider than others. Home sizes its one column to its
// widest pane's content, so a timeline whose years or filters cannot fit
// under a wider font pushes every pane beside it off the screen. Widening the
// timeline's text here stands in for that font on any host.
for (const viewport of [
  { name: "phone", width: 345, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
]) {
  // llmlint: ignore[browser_journeys_run_against_the_built_app] This workspace keeps each app's browser journeys on that app's own Nx e2e target, as CLAUDE.md's Journeys section records; `timeline:e2e` depends on the production prerender, so this host-composed navigation drives the built artifact, and moving it to a separate e2e project would restructure the whole workspace.
  test(`host-composed timeline keeps Home's panes on a ${viewport.name} under a wider font`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openTimeline(page, "");
    const timeline = page.getByRole("region", {
      name: "Educated and Experienced",
    });
    const awards = page.getByRole("region", { name: "Selected awards" });
    await expect(
      timeline.getByRole("region", { name: "Timeline visualization" }),
    ).toBeVisible();
    await expect(awards).toBeVisible();
    // llmlint: ignore-block[tests_mirror_real_usage] This stands in for a visitor whose host resolves the shared font stack to a wider system font, a platform condition no click, key or navigation can reach; it widens only the timeline's text and leaves every interaction and assertion on the real composed page.
    await timeline.evaluate((pane) => {
      pane.style.letterSpacing = "0.08em";
    });
    // llmlint: ignore-end[tests_mirror_real_usage]
    for (const pane of [timeline, awards]) {
      const box = await pane.boundingBox();
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
        viewport.width + 1,
      );
    }
  });
}

// The standalone remote ships no shell chrome, so what a visitor sees of the
// shared theme is the page behind the timeline: its paper canvas, its ink text,
// and the type both inherit. Asserting the painted document rather than the
// custom properties keeps this failing only when the visitor's page changes.
// llmlint: ignore-block[browser_journeys_run_against_the_built_app] This journey stays on `timeline:e2e`, the app-owned e2e target CLAUDE.md's Journeys section keeps every browser suite on, and it already runs against the built app: that target depends on the production prerender, so it navigates the deployed artifact. Splitting e2e into separate projects is a workspace restructure this change does not make.
test("standalone remote loads the shared design-system foundation", async ({
  page,
}) => {
  await openTimeline(page, "remotes/timeline/");
  await expect(
    page.getByRole("region", { name: "Educated and Experienced" }),
  ).toBeVisible();
  const canvas = page.getByRole("document");
  await expect(canvas).toHaveCSS(
    "font-family",
    'Inter, "Segoe UI", system-ui, -apple-system, Helvetica, Arial, sans-serif',
  );
  await expect(canvas).toHaveCSS("background-color", "rgb(251, 252, 253)");
  await expect(canvas).toHaveCSS("color", "rgb(28, 39, 48)");
});
// llmlint: ignore-end[browser_journeys_run_against_the_built_app]
