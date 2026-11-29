import { expect, type Page, test } from "@playwright/test";
import { courses, relatedSoftwareFor } from "@site/data-access-courses";
import { routeJourneys } from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This workspace keeps each app's browser journeys on that app's own Nx e2e target by design (CLAUDE.md, Journeys), and the journeys still drive the built artifact: courses:e2e depends on shell:prerender, so both render paths these tests open are the composed production bundle Pages publishes, never a development server. Splitting a separate e2e project out is a workspace-wide restructuring this change does not make.

const renderPaths: ReadonlyArray<{ name: string; path: string }> = [
  { name: "host-composed", path: "courses" },
  { name: "standalone remote", path: "remotes/courses/" },
];

const courseList = (page: Page) =>
  page.getByRole("region", { name: "Course list" });

function pane(page: Page, title: string) {
  return courseList(page).getByRole("article", { name: title, exact: true });
}

async function openCourses(page: Page, path: string, view?: string) {
  await page.goto(view ? `${path}?courses-view=${view}` : path);
  await expect(
    page.getByRole("heading", { level: 1, name: "Courses", exact: true }),
  ).toBeVisible();
}

routeJourneys("courses", {
  hero: {
    alt: "Fourier series equations chalked on a blackboard",
    image: "courses-banner",
  },
  contentChunk: "courses-content",
  sections: courseList,
});

for (const renderPath of renderPaths) {
  test(`${renderPath.name} shows the live banner and every course pane`, async ({
    page,
  }) => {
    await openCourses(page, renderPath.path);
    await expect(
      page.getByText(
        "I've taught hundreds of students at multiple universities. Browse my courses below.",
      ),
    ).toBeVisible();
    await expect(courseList(page).getByRole("article")).toHaveCount(
      courses.length,
    );

    for (const course of courses) {
      const card = pane(page, course.title);
      await expect(
        card.getByRole("heading", { level: 2, name: course.title }),
      ).toBeVisible();
      await expect(
        card.getByText(course.id.replace("-", " "), { exact: true }),
      ).toBeVisible();
      if (course.description)
        await expect(card).toContainText(
          course.description.replace(/\s+/g, " "),
        );
      await expect(
        card
          .getByRole("list", { name: "Periods taught" })
          .getByRole("listitem"),
      ).toHaveText(course.periods_taught ?? []);
      await expect(
        card.getByText(course.university_name ?? "", { exact: true }),
      ).toBeVisible();
      await expect(
        card
          .getByRole("region", { name: `${course.title} topics` })
          .getByRole("heading", { name: "Topics Covered" }),
      ).toBeVisible();
      // Topics are listed as the vendored data holds them today; their child
      // topics are not in it yet.
      await expect(
        card
          .getByRole("region", { name: `${course.title} topics` })
          .getByRole("listitem"),
      ).toHaveText(course.topics ?? []);
    }

    const modeling = pane(page, "Financial Modeling");
    await expect(
      modeling.getByText("Evaluations", { exact: true }),
    ).toBeVisible();
    await expect(modeling.getByText("4.5", { exact: true })).toBeVisible();
    await expect(modeling.getByText("/5", { exact: true })).toBeVisible();
    await expect(
      modeling.getByRole("link", { name: "Website" }),
    ).toHaveAttribute(
      "href",
      "https://nickderobertis.github.io/fin-model-course",
    );
  });

  test(`${renderPath.name} closes each course with the software it is taught with`, async ({
    page,
  }) => {
    await openCourses(page, renderPath.path);
    const withSoftware = courses.filter(
      (course) => relatedSoftwareFor(course).length > 0,
    );
    expect(withSoftware.map(({ title }) => title)).toEqual([
      "Financial Modeling",
    ]);

    for (const course of courses) {
      const section = pane(page, course.title).getByRole("region", {
        name: "View related software",
      });
      const projects = relatedSoftwareFor(course);
      if (projects.length === 0) {
        await expect(section).toHaveCount(0);
        continue;
      }
      await expect(section.getByRole("listitem")).toHaveCount(projects.length);
      for (const project of projects) {
        const title = project.display_name ?? project.name;
        const card = section.getByRole("listitem", {
          name: title,
          exact: true,
        });
        await expect(
          card.getByRole("heading", { level: 4, name: title }),
        ).toBeVisible();
        await expect(
          card.getByText(project.package_name ?? project.name, { exact: true }),
        ).toBeVisible();
        if (project.description)
          await expect(card).toContainText(
            project.description.replace(/\s+/g, " ").trim(),
          );
        await expect(
          card.getByRole("link", { name: "Github" }),
        ).toHaveAttribute("href", project.repository_url ?? "");
        await expect(card.getByRole("link", { name: "Docs" })).toHaveAttribute(
          "href",
          project.docs_url ?? "",
        );
      }
    }
  });

  test(`${renderPath.name} reads a dark pane in the on-dark tokens with its university on a light plate`, async ({
    page,
  }) => {
    await openCourses(page, renderPath.path);
    const dark = pane(page, "Debt and Money Markets");
    const light = pane(page, "Financial Modeling");
    // llmlint: ignore[tests_mirror_real_usage] Which surface a pane is painted on, and the plate under the university's mark, have no accessible form; each element is still found by its role and name.
    const fill = (element: ReturnType<Page["getByText"]>) =>
      element.evaluate((node) => getComputedStyle(node).backgroundColor);
    await expect(
      dark.getByRole("heading", { level: 2, name: "Debt and Money Markets" }),
    ).toHaveCSS("color", "rgb(255, 255, 255)");
    expect(await fill(dark.getByText("UF", { exact: true }))).toBe(
      "rgb(255, 255, 255)",
    );
    expect(await fill(light.getByText("UF", { exact: true }))).toBe(
      "rgb(255, 255, 255)",
    );
    await expect(dark.getByText("UF", { exact: true })).toHaveCSS(
      "color",
      "rgb(15, 42, 63)",
    );
  });

  test(`${renderPath.name} distinguishes full and sparse course details`, async ({
    page,
  }) => {
    await openCourses(page, renderPath.path);

    const fullCourse = pane(page, "Financial Modeling");
    await fullCourse.getByText("Explore Financial Modeling details").click();
    await expect(
      fullCourse.getByRole("heading", { name: "Textbook" }),
    ).toBeVisible();
    await expect(
      fullCourse.getByRole("heading", { name: "Prerequisites" }),
    ).toBeVisible();
    await expect(
      fullCourse.getByRole("heading", { name: "Grading" }),
    ).toBeVisible();
    await expect(
      fullCourse.getByRole("heading", { name: "Resources" }),
    ).toBeVisible();
    await expect(
      fullCourse.getByRole("link", { name: "Python from Scratch" }),
    ).toHaveAttribute("href", /waterloo/);

    const sparseCourse = pane(page, "Financial Management Lab");
    await expect(sparseCourse.getByText("Spring 2014")).toBeVisible();
    await expect(
      sparseCourse.getByText("Virginia Commonwealth University", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(sparseCourse.getByText("Evaluations")).toHaveCount(0);
    await expect(
      sparseCourse.getByRole("link", { name: "Website" }),
    ).toHaveCount(0);
    await expect(sparseCourse.getByText(/Explore .* details/)).toHaveCount(0);
    await expect(
      sparseCourse.getByLabel("Financial Management Lab topics"),
    ).toContainText("Excel");
  });

  test(`${renderPath.name} exposes loading, empty, and error states`, async ({
    page,
  }) => {
    await page.goto(`${renderPath.path}?courses-view=loading`, {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("status", { name: "Loading courses", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Courses", exact: true }),
    ).toBeVisible();
    await expect(courseList(page)).toBeVisible();

    await openCourses(page, renderPath.path, "empty");
    await expect(page.getByRole("status")).toContainText("No courses to show");
    await expect(page.getByRole("status")).toContainText(
      "Course information will appear here when it is available.",
    );
    await expect(courseList(page)).toHaveCount(0);

    await openCourses(page, renderPath.path, "error");
    await expect(page.getByRole("alert")).toContainText(
      "Courses are unavailable",
    );
    await expect(page.getByRole("alert")).toContainText(
      "Please try again later.",
    );
    await expect(courseList(page)).toHaveCount(0);
  });

  test(`${renderPath.name} course panes respond from mobile through desktop`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openCourses(page, renderPath.path);
    const course = pane(page, "Financial Modeling");
    const title = course.getByRole("heading", {
      level: 2,
      name: "Financial Modeling",
      exact: true,
    });
    const topics = course.getByLabel("Financial Modeling topics");
    const mobileTitle = await title.boundingBox();
    const mobileTopics = await topics.boundingBox();
    expect(mobileTitle).not.toBeNull();
    expect(mobileTopics).not.toBeNull();
    expect(mobileTopics?.y).toBeGreaterThan(
      (mobileTitle?.y ?? 0) + (mobileTitle?.height ?? 0),
    );
    expect(
      Math.abs((mobileTopics?.x ?? 0) - (mobileTitle?.x ?? 0)),
    ).toBeLessThan(10);

    await page.setViewportSize({ width: 800, height: 900 });
    const tabletTitle = await title.boundingBox();
    const tabletTopics = await topics.boundingBox();
    expect(tabletTitle).not.toBeNull();
    expect(tabletTopics).not.toBeNull();
    expect(tabletTopics?.x).toBeGreaterThan(
      (tabletTitle?.x ?? 0) + (tabletTitle?.width ?? 0),
    );

    await page.setViewportSize({ width: 1280, height: 900 });
    const desktopTitle = await title.boundingBox();
    const desktopTopics = await topics.boundingBox();
    expect(desktopTitle).not.toBeNull();
    expect(desktopTopics).not.toBeNull();
    expect(desktopTopics?.x).toBeGreaterThan(
      (desktopTitle?.x ?? 0) + (desktopTitle?.width ?? 0),
    );
  });
}
