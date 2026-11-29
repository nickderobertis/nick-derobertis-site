import { expect, type Page, test } from "@playwright/test";
import type { ResearchStatus } from "@site/data-access-core";
import {
  buildResearchProjectModels,
  joinNames,
  research,
  resourceLabel,
} from "@site/data-access-research";
import { routeJourneys } from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This workspace keeps each app's browser journeys on that app's own Nx e2e target by design (CLAUDE.md, Journeys), and the journeys still drive the built artifact: research:e2e depends on shell:prerender, so both render paths these tests open are the composed production bundle Pages publishes, never a development server. Splitting a separate e2e project out is a workspace-wide restructuring this change does not make.

const renderPaths: ReadonlyArray<{ label: string; path: string }> = [
  { label: "host-composed", path: "research" },
  { label: "standalone", path: "remotes/research/" },
];

const sections = (page: Page) =>
  page.getByRole("region", { name: /^(Working Papers|Works in Progress)$/ });

routeJourneys("research", {
  hero: { alt: "Shelves of books in a library", image: "research-banner" },
  contentChunk: "research-content",
  sections,
});

for (const renderPath of renderPaths) {
  test.describe(`research ${renderPath.label}`, () => {
    test("shows the live banner over every working paper and work in progress", async ({
      page,
    }) => {
      await page.goto(renderPath.path);
      await expect(
        page.getByRole("heading", { level: 1, name: "Research Works" }),
      ).toBeVisible();
      await expect(
        page.getByText(
          "I received a Ph.D. in Finance from the University of Florida and currently focus on market intervention, alternative assets, and behavioral finance. Find my projects here or on my CV.",
        ),
      ).toBeVisible();

      const statuses: ReadonlyArray<[string, ResearchStatus]> = [
        ["Working Papers", "working_paper"],
        ["Works in Progress", "work_in_progress"],
      ];
      for (const [heading, status] of statuses) {
        const section = page.getByRole("region", { name: heading });
        const models = buildResearchProjectModels(research, status);
        await expect(section.getByRole("article")).toHaveCount(models.length);
        for (const { project, categories, coauthors } of models) {
          const pane = section.getByRole("article", { name: project.title });
          await expect(
            pane.getByRole("heading", { level: 3, name: project.title }),
          ).toBeVisible();
          if (project.description)
            await expect(pane).toContainText(project.description.trim());
          if (coauthors.length)
            await expect(pane).toContainText(
              `With ${joinNames(coauthors.map(({ name }) => name))}`,
            );
          await expect(
            pane
              .getByRole("list", { name: "Research categories" })
              .getByRole("listitem"),
          ).toHaveText(categories.map(({ name }) => name));
        }
      }
    });

    test("shows coauthors and links only when a project has them", async ({
      page,
    }) => {
      await page.goto(renderPath.path);
      const withResource = page.getByRole("article", {
        name: /Valuation without Cash Flows/,
      });
      const resource = research.projects?.[0]?.resources?.[0];
      if (!resource)
        throw new Error("the CV no longer lists the overview video");
      await expect(
        withResource.getByRole("heading", { name: "Links" }),
      ).toBeVisible();
      await expect(
        withResource.getByRole("link", { name: resourceLabel(resource) }),
      ).toHaveAttribute("href", "https://youtu.be/8mMqLpFPK7M");
      const withCoauthors = page.getByRole("article", {
        name: /Government Equity Capital Market Intervention/,
      });
      await expect(withCoauthors).toContainText(
        "With Andy Naranjo and Mahendrarajah Nimalendran",
      );
      await expect(
        withCoauthors.getByRole("heading", { name: "Links" }),
      ).toHaveCount(0);
      await expect(withResource.getByText(/^With /)).toHaveCount(0);
    });

    test("shows its empty state from the data boundary", async ({ page }) => {
      await page.goto(`${renderPath.path}?research-scenario=empty`);
      await expect(
        page.getByRole("heading", { name: "No research projects yet" }),
      ).toBeVisible();
      await expect(
        page.getByText("New research will appear here."),
      ).toBeVisible();
      await expect(sections(page)).toHaveCount(0);
    });

    test("shows its error state when the data boundary fails", async ({
      page,
    }) => {
      await page.goto(`${renderPath.path}?research-scenario=error`);
      await expect(
        page.getByRole("heading", { name: "Research is unavailable" }),
      ).toBeVisible();
      await expect(
        page.getByText(
          "The research collection could not be loaded. Please try again later.",
        ),
      ).toBeVisible();
      await expect(sections(page)).toHaveCount(0);
    });

    test("shows its skeleton for the loading preview, then renders", async ({
      page,
    }) => {
      await page.goto(`${renderPath.path}?research-scenario=loading`, {
        waitUntil: "domcontentloaded",
      });
      await expect(
        page.getByRole("status", { name: "Loading research", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("region", { name: "Working Papers" }),
      ).toBeVisible();
    });

    test("reflows project panes on a narrow viewport", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(renderPath.path);
      const project = page.getByRole("article", {
        name: /Valuation without Cash Flows/,
      });
      await expect(project).toBeVisible();
      const categories = await project
        .getByRole("list", { name: "Research categories" })
        .boundingBox();
      const heading = await project
        .getByRole("heading", { name: /Valuation without Cash Flows/ })
        .boundingBox();
      expect(categories).not.toBeNull();
      expect(heading).not.toBeNull();
      expect(categories?.y).toBeLessThan(heading?.y ?? 0);
    });

    for (const viewport of [
      { name: "desktop", width: 1455, height: 900 },
      { name: "tablet", width: 783, height: 1024 },
      { name: "mobile", width: 390, height: 844 },
    ]) {
      test(`fits the ${viewport.name} research viewport`, async ({ page }) => {
        await page.setViewportSize({
          width: viewport.width,
          height: viewport.height,
        });
        await page.goto(renderPath.path);
        const firstProject = page.getByRole("article", {
          name: /Valuation without Cash Flows/,
        });
        await firstProject.scrollIntoViewIfNeeded();
        const box = await firstProject.boundingBox();
        expect(box?.width).toBeLessThanOrEqual(viewport.width);
      });
    }
  });
}
