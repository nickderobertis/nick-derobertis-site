import { expect, type Page, test } from "@playwright/test";
import { expectIcon, heldDataJourneys } from "@site/e2e-harness";
import { liveChartCategoryAccessibleLabels } from "./live-snapshot";
import { unreachedSkillNames } from "./unreached-skills";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design, as CLAUDE.md's Journeys section records: `skills:e2e` depends on
// the production prerender, and scripts/serve/serve-e2e.mjs serves those built
// bytes, so every journey here drives the bundle a visitor receives rather than
// a dev server. Splitting them into a separate e2e project would restructure
// the whole workspace.

// llmlint: ignore[e2e_not_mocked] Holding the pane's data unresolved is the journey's subject, because only then does a browser see the pane's skeleton: the helper delays the server's own response and changes no byte of it, so the real boundary still runs.
heldDataJourneys("skills", {
  url: "**/remotes/skills/**",
  marker: "Frameworks",
  content: (page) => page.getByRole("img", { name: "Skills sunburst chart" }),
});

const renderPaths = [
  { name: "host-composed", url: "" },
  { name: "standalone remote", url: "remotes/skills/" },
];

async function openSkills(page: Page, url: string, state?: string) {
  await page.goto(state ? `${url}?skills-state=${state}` : url);
}

for (const renderPath of renderPaths) {
  test(`${renderPath.name} renders the recursive skills tree`, async ({
    page,
  }) => {
    await openSkills(page, renderPath.url);
    await expect(
      page.getByRole("heading", { name: "Skilled in…" }),
    ).toBeVisible();
    await expect(
      page.getByText("Browse 183 skills in 7 categories"),
    ).toBeVisible();
    await expect(
      page.getByRole("img", { name: "Skills sunburst chart" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Explore Programming category" }),
    ).toBeVisible();
    await expect(
      page.getByLabel(/category, \d+ skills|, level \d$/),
    ).toHaveCount(209);
  });

  test(`${renderPath.name} draws the restored tree's categories and explores each one`, async ({
    page,
  }) => {
    await openSkills(page, renderPath.url);
    // The live sunburst's categories, each sized by the skills one level down
    // the tree the CV's parents build, in the order and with the counts the
    // committed snapshot of the live site gives them.
    await expect(page.getByLabel(/ category, \d+ skills$/)).toHaveCount(7);
    const categories = await page
      .getByLabel(/ category, \d+ skills$/)
      .evaluateAll((sectors) =>
        sectors.map((sector) => sector.getAttribute("aria-label")),
      );
    expect(categories).toEqual(liveChartCategoryAccessibleLabels);
    // Every sector the chart draws is labelled, and none names one of the
    // skills no category leads to in the CV, which the live site never showed.
    const sectors = await page
      .getByLabel(/category, \d+ skills|, level \d$/)
      .evaluateAll((all) =>
        all.map((sector) =>
          (sector.getAttribute("aria-label") ?? "")
            .replace(/( category, \d+ skills|, level \d)$/, "")
            .toLowerCase(),
        ),
      );
    expect(sectors).toHaveLength(209);
    const unreached = unreachedSkillNames();
    expect(unreached.length).toBeGreaterThan(0);
    expect(
      unreached.filter((name) => sectors.includes(name.toLowerCase())),
    ).toEqual([]);
    const explored: [category: string, skills: number][] = [
      ["Frameworks", 66],
      ["Presentation", 9],
      ["IoT", 4],
    ];
    for (const [name, count] of explored) {
      await page
        .getByRole("button", { name: `Explore ${name} category` })
        .click();
      await expect(page.getByText(`${name} expanded.`)).toBeVisible();
      await expect(
        page.getByLabel(/category, \d+ skills|, level \d$/),
      ).toHaveCount(count + 1);
      await page.getByRole("button", { name: `Zoom out from ${name}` }).click();
      await expect(
        page.getByLabel(/category, \d+ skills|, level \d$/),
      ).toHaveCount(209);
    }
  });

  test(`${renderPath.name} tells a visitor how to use whichever view is showing, as the live site does`, async ({
    page,
  }) => {
    await openSkills(page, renderPath.url);
    const pane = page.getByRole("region", { name: "Skilled in…" });
    await expect(
      pane.getByText(
        "Browse 183 skills in 7 categories. Click inner categories in the chart to zoom in and out, or click the button below to switch to a dropdown view",
        { exact: true },
      ),
    ).toBeVisible();
    const options = pane.getByRole("region", { name: "Skills options" });
    await expect(
      options.getByRole("heading", { name: "Skills Options" }),
    ).toBeVisible();
    await options.getByRole("button", { name: "View Dropdowns" }).click();
    await expect(
      pane.getByText(
        "Browse 183 skills in 7 categories. Click the dropdowns to see nested skills, or click the button below to switch to a sunburst chart view",
        { exact: true },
      ),
    ).toBeVisible();
    await options.getByRole("button", { name: "View Chart" }).click();
    await expect(
      page.getByRole("img", { name: "Skills sunburst chart" }),
    ).toBeVisible();
  });

  test(`${renderPath.name} reveals stats on hover and keyboard focus`, async ({
    page,
  }) => {
    await openSkills(page, renderPath.url);
    const programming = page.getByRole("button", {
      name: "Explore Programming category",
    });
    await programming.hover();
    const stats = page.getByRole("complementary", { name: "Skill stats" });
    await expect(stats).toContainText("Programming");
    await expect(stats).toContainText("High Aptitude");
    await expect(stats).toContainText("Est. Hours: 21,724");
    await programming.focus();
    await expect(stats).toContainText("First used: 14 years ago");
  });

  test(`${renderPath.name} drills into and out of a category`, async ({
    page,
  }) => {
    await openSkills(page, renderPath.url);
    await page
      .getByRole("button", { name: "Explore Programming category" })
      .click();
    await expect(page.getByText("Programming expanded.")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Zoom out from Programming" }),
    ).toBeVisible();
    await expect(
      page.getByLabel(/category, \d+ skills|, level \d$/),
    ).toHaveCount(54);
    await page
      .getByRole("button", { name: "Zoom out from Programming" })
      .press("Enter");
    await expect(
      page.getByRole("button", { name: "Explore Frameworks category" }),
    ).toBeVisible();
  });

  test(`${renderPath.name} browses skills through the dropdown tree`, async ({
    page,
  }) => {
    await openSkills(page, renderPath.url);
    await page.getByRole("button", { name: "View Dropdowns" }).click();
    const tree = page.getByRole("list", { name: "Skills by category" });
    await tree.getByRole("button", { name: /^Programming Level/ }).click();
    const programming = page.getByRole("list", { name: "Programming skills" });
    await expect(
      programming.getByRole("listitem").filter({ hasText: /^Python ?Level/ }),
    ).toContainText("Est. Hours: 12,290");
    await page.getByRole("button", { name: "View Chart" }).click();
    await expect(
      page.getByRole("img", { name: "Skills sunburst chart" }),
    ).toBeVisible();
  });

  for (const state of ["empty", "loading", "error"]) {
    test(`${renderPath.name} presents its ${state} state`, async ({ page }) => {
      await openSkills(page, renderPath.url, state);
      if (state === "loading") {
        await expect(
          page.getByRole("status", { name: "Loading skills", exact: true }),
        ).toBeVisible();
        return;
      }
      const expected =
        state === "empty" ? "No skills are available." : "Skills unavailable";
      await expect(
        page
          .getByRole(state === "error" ? "alert" : "status")
          .filter({ hasText: expected }),
      ).toBeVisible();
    });
  }

  test(`${renderPath.name} rejects an invalid preview state`, async ({
    page,
  }) => {
    await openSkills(page, renderPath.url, "not-a-skills-state");
    await expect(
      page.getByRole("img", { name: "Skills sunburst chart" }),
    ).toBeVisible();
  });

  for (const viewport of [
    { height: 900, name: "desktop", width: 1110 },
    { height: 1024, name: "tablet", width: 768 },
    { height: 812, name: "mobile", width: 375 },
  ]) {
    test(`${renderPath.name} is responsive at ${viewport.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await openSkills(page, renderPath.url);
      const pane = page.getByRole("region", { name: "Skilled in…" });
      const box = await pane.boundingBox();
      expect(box?.width).toBeLessThanOrEqual(viewport.width);
      await expect(
        page.getByRole("button", { name: "View Dropdowns" }),
      ).toBeVisible();
    });
  }
}

test("standalone skills remote loads the shared design-system", async ({
  page,
}) => {
  await openSkills(page, "remotes/skills/");
  const tokens = await page
    .getByRole("region", { name: "Skilled in…" })
    .evaluate((element) => {
      const styles = getComputedStyle(element.ownerDocument.documentElement);
      return {
        fontFamily: styles.fontFamily,
        navy: styles.getPropertyValue("--navy").trim(),
      };
    });
  // llmlint: ignore[tests_mirror_real_usage] Pins shared visual tokens behind browser goldens.
  expect(tokens).toEqual({
    fontFamily:
      'Inter, "Segoe UI", system-ui, -apple-system, Helvetica, Arial, sans-serif',
    navy: "#0f2a3f",
  });
});

for (const renderPath of renderPaths)
  test(`${renderPath.name} keeps the live site's skills info marker, described by its note`, async ({
    page,
  }) => {
    await openSkills(page, renderPath.url);
    const options = page
      .getByRole("region", { name: "Skilled in…" })
      .getByRole("region", { name: "Skills options" });
    const info = options.getByRole("button", { name: "About this view" });
    await expect(info).toBeVisible();
    await expect(info).toHaveAccessibleDescription(
      /^Each segment is a skill, inside the category it is filed under/,
    );
    await expectIcon(page, options, "circle-info");
  });
