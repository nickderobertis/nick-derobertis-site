import { expect, type Page, test } from "@playwright/test";
import {
  softwareProjectBadges,
  softwareProjects,
} from "@site/data-access-software";
import { expectIconsAudited, routeJourneys } from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This workspace keeps each app's browser journeys on that app's own Nx e2e target by design (CLAUDE.md, Journeys), and the journeys still drive the built artifact: software:e2e depends on shell:prerender, so both render paths these tests open are the composed production bundle Pages publishes, never a development server. Splitting a separate e2e project out is a workspace-wide restructuring this change does not make.

const renderPaths: ReadonlyArray<{ name: string; path: string }> = [
  { name: "host-composed", path: "software" },
  { name: "standalone remote", path: "remotes/software/" },
];

const grid = (page: Page) =>
  page.getByRole("region", { name: "Software projects" });

function card(page: Page, title: string) {
  return grid(page).getByRole("article", { name: title, exact: true });
}

async function openSoftware(page: Page, path: string, view?: string) {
  await page.goto(view ? `${path}?software-view=${view}` : path);
  await expect(
    page.getByRole("heading", { level: 1, name: "Open-Source Software" }),
  ).toBeVisible();
}

/** Every project the vendored CV data names a logo for, by its card's title. */
const projectsWithLogos = softwareProjects
  .filter((project) => project.logo_url || project.logo_base64)
  .map((project) => project.display_name ?? project.name);

routeJourneys("software", {
  hero: {
    alt: "A laptop showing code on a desk beside a stack of books",
    image: "software-banner",
  },
  contentChunk: "software-content",
  sections: grid,
});

for (const renderPath of renderPaths) {
  test(`${renderPath.name} marks a logo-less card with a microchip and each link with its icon`, async ({
    page,
  }) => {
    await openSoftware(page, renderPath.path);
    await expect(grid(page).getByRole("article")).toHaveCount(
      softwareProjects.length,
    );
    // Every icon in the grid is a mapped glyph within 32px, filled in one
    // opaque colour that reads at 3:1 against its surface.
    await expectIconsAudited(page, grid(page));
    // llmlint: ignore[e2e_uses_accessible_selectors] Icons are decoration with no role of their own, so each card's are read by the attribute Icon writes; the cards and links holding them are named by role.
    const rendered = await grid(page)
      .getByRole("article")
      .evaluateAll((cards) =>
        cards.map((card) => ({
          title: card.querySelector("h2")?.textContent ?? "",
          chip: card.querySelectorAll(
            '.software-card-heading svg[data-icon="microchip"]',
          ).length,
          links: [...card.querySelectorAll(".software-links a")].map(
            (link) =>
              `${link.textContent?.trim()}:${link.querySelector("svg")?.getAttribute("data-icon")}`,
          ),
        })),
      );
    for (const project of softwareProjects) {
      const title = project.display_name ?? project.name;
      const shown = rendered.find((card) => card.title === title);
      expect(shown, title).toBeDefined();
      // The microchip stands in only where the CV names no logo.
      expect(shown?.chip, title).toBe(
        projectsWithLogos.includes(title) ? 0 : 1,
      );
      expect(shown?.links, title).toEqual([
        ...(project.repository_url ? ["Github:github"] : []),
        ...(project.docs_url ? ["Docs:book"] : []),
      ]);
    }
    expect(rendered.some(({ chip }) => chip === 1)).toBe(true);
  });

  test(`${renderPath.name} shows the live banner and every project card`, async ({
    page,
  }) => {
    await openSoftware(page, renderPath.path);

    await expect(
      page.getByText(
        "I am a strong believer in and avid developer of open-source software, especially Python packages. View the projects here or on my Github profile.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "View on Github" }),
    ).toHaveAttribute("href", "https://github.com/nickderobertis");
    await expect(grid(page).getByRole("article")).toHaveCount(
      softwareProjects.length,
    );

    const pyExLatex = softwareProjects.find(({ id }) => id === "py-ex-latex");
    if (!pyExLatex) throw new Error("the CV no longer lists py-ex-latex");
    const latex = card(page, "Python Extends LaTeX");
    await expect(
      latex.getByText(pyExLatex.package_name ?? pyExLatex.name, {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      latex.getByText(/Create LaTeX documents using only Python/),
    ).toBeVisible();
    await expect(latex.getByRole("link", { name: "Github" })).toHaveAttribute(
      "href",
      pyExLatex.repository_url ?? "",
    );
    await expect(latex.getByRole("link", { name: "Docs" })).toHaveAttribute(
      "href",
      pyExLatex.docs_url ?? "",
    );
    await expect(
      latex.getByRole("list", { name: "Project facts" }).getByRole("listitem"),
    ).toHaveText(softwareProjectBadges(pyExLatex));

    // A project the CV records no logo or documentation for still reads as a
    // card, with the code glyph in place of a logo and only its code linked.
    const sparse = card(page, "Github Actions Python Project Version");
    await expect(sparse.getByRole("img")).toHaveCount(0);
    await expect(sparse.getByRole("link", { name: "Docs" })).toHaveCount(0);
    await expect(sparse.getByRole("link", { name: "Github" })).toBeVisible();
  });

  test(`${renderPath.name} draws every CV logo from the software remote's own derivative`, async ({
    page,
  }) => {
    const foreign: string[] = [];
    page.on("request", (request) => {
      if (
        request.resourceType() === "image" &&
        new URL(request.url()).origin !== new URL(page.url()).origin
      )
        foreign.push(request.url());
    });
    await openSoftware(page, renderPath.path);
    expect(projectsWithLogos).toHaveLength(22);

    for (const title of projectsWithLogos) {
      const logo = card(page, title).getByRole("img", {
        name: `${title} logo`,
        exact: true,
      });
      await logo.scrollIntoViewIfNeeded();
      // llmlint: ignore-block[tests_mirror_real_usage] Whether a logo decoded, from which file, and whether any image left the site has no accessible form, and the acceptance this proves is exactly that provenance; each logo is still found by the alt text a visitor's assistive technology reads, on a page reached by a real navigation.
      await expect
        .poll(() =>
          logo.evaluate((image: HTMLImageElement) =>
            image.complete ? image.naturalWidth : 0,
          ),
        )
        .toBeGreaterThan(0);
      const source = new URL(
        await logo.evaluate((image: HTMLImageElement) => image.currentSrc),
      );
      expect(source.origin, title).toBe(new URL(page.url()).origin);
      expect(source.pathname, title).toMatch(
        /^\/[a-z0-9-]+\/remotes\/software\/logo-[a-z0-9-]+(?:-\d+)?\.[0-9a-f]+\.(?:svg|avif|webp|png)$/,
      );
    }
    expect(foreign).toEqual([]);
    // llmlint: ignore-end[tests_mirror_real_usage]
  });

  test(`${renderPath.name} exposes loading, empty, and error states`, async ({
    page,
  }) => {
    await page.goto(`${renderPath.path}?software-view=loading`, {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("status", { name: "Loading software", exact: true }),
    ).toBeVisible();
    await expect(grid(page)).toBeVisible();

    await openSoftware(page, renderPath.path, "empty");
    await expect(page.getByRole("status")).toContainText(
      "No software projects to show",
    );
    await expect(page.getByRole("status")).toContainText(
      "New open-source work will appear here.",
    );
    await expect(grid(page)).toHaveCount(0);

    await openSoftware(page, renderPath.path, "error");
    await expect(page.getByRole("alert")).toContainText(
      "Software projects are unavailable",
    );
    await expect(page.getByRole("alert")).toContainText(
      "Please try again later.",
    );
    await expect(grid(page)).toHaveCount(0);
  });

  test(`${renderPath.name} project grid responds from mobile through desktop`, async ({
    page,
  }) => {
    const columns = () =>
      grid(page).evaluate(
        (element) =>
          getComputedStyle(element).gridTemplateColumns.split(" ").length,
      );
    await page.setViewportSize({ width: 390, height: 844 });
    await openSoftware(page, renderPath.path);
    await expect(grid(page)).toBeVisible();
    expect(await columns()).toBe(1);

    await page.setViewportSize({ width: 800, height: 900 });
    expect(await columns()).toBe(2);

    await page.setViewportSize({ width: 1280, height: 900 });
    expect(await columns()).toBe(3);
  });
}
