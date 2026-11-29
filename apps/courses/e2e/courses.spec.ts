import { expect, type Page, test } from "@playwright/test";
import { courses, relatedSoftwareFor } from "@site/data-access-courses";
import { paletteTokens } from "@site/design-system/tokens";
import {
  computedColour,
  contrastRatio,
  expectIcon,
  expectSolidMark,
  expectSolidMarkFixturesRefused,
  hexColour,
  parseCssColor,
  routeJourneys,
  sameColour,
} from "@site/e2e-harness";
import { type RenderedTopic, topicMismatches } from "./topics";

// llmlint: ignore-file[e2e_uses_accessible_selectors] Icons and the university's light plate are decoration with no role of their own, so they are read by the attribute Icon writes and the plate's class; every card, heading, list and logo around them is found by role and name.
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
        // Each link carries the live card's icon.
        await expectIcon(
          page,
          card.getByRole("link", { name: "Github" }),
          "github",
        );
        await expectIcon(
          page,
          card.getByRole("link", { name: "Docs" }),
          "book",
        );
      }
    }
  });

  test(`${renderPath.name} lays out each course's Topics Covered as one card per main topic`, async ({
    page,
  }) => {
    await openCourses(page, renderPath.path);
    for (const course of courses) {
      const region = pane(page, course.title).getByRole("region", {
        name: `${course.title} topics`,
      });
      const expected = course.topics ?? [];
      // One card per main topic, each headed by the topic's title.
      const cards = region.getByRole("listitem").filter({
        has: page.getByRole("heading", { level: 4 }),
      });
      await expect(cards).toHaveCount(expected.length);
      const rendered: RenderedTopic[] = [];
      for (const [index, topic] of expected.entries()) {
        const card = cards.nth(index);
        await expect(
          card.getByRole("heading", { level: 4, name: topic.title }),
        ).toBeVisible();
        const children = card.getByRole("list", {
          name: `${topic.title} topics`,
        });
        rendered.push({
          title:
            (await card.getByRole("heading", { level: 4 }).textContent()) ?? "",
          children: (topic.children ?? []).length
            ? await children.getByRole("listitem").allTextContents()
            : [],
        });
        if ((topic.children ?? []).length)
          // An ordered list, so a reader hears each child's place in it.
          expect(await children.evaluate((list) => list.tagName)).toBe("OL");
        // As on the live site, a topic shows an icon only if its data names one.
        if (!topic.logo_fa_icon_class_str)
          await expect(
            card.getByRole("heading", { level: 4 }).locator("svg"),
          ).toHaveCount(0);
      }
      expect(topicMismatches(course.title, rendered, expected)).toEqual([]);
    }
  });

  test(`${renderPath.name} marks the evaluations with the live site's tasks icon`, async ({
    page,
  }) => {
    await openCourses(page, renderPath.path);
    for (const course of courses) {
      const card = pane(page, course.title);
      if (course.evaluation_score == null) {
        await expect(card.locator('svg[data-icon="list-check"]')).toHaveCount(
          0,
        );
        continue;
      }
      const evaluation = card.locator(".course-evaluation");
      await expect(evaluation.getByText("Evaluations")).toBeVisible();
      await expectIcon(page, evaluation, "list-check");
    }
  });

  test(`${renderPath.name} shows each university's logo from the remote's own derivative`, async ({
    page,
  }) => {
    const responses = new Map<string, number>();
    page.on("response", (response) =>
      responses.set(response.url(), response.status()),
    );
    await openCourses(page, renderPath.path);
    for (const course of courses) {
      const logo = pane(page, course.title).getByRole("img", {
        name: `${course.university_name} logo`,
      });
      await logo.scrollIntoViewIfNeeded();
      await expect(logo).toBeVisible();
      // Drawn as a mask of this remote's derivatives; the one the browser
      // picks for its format and resolution is fetched, and succeeds.
      const pattern = new RegExp(
        `/remotes/courses/logo-${course.university_id}-\\d+\\.[0-9a-f]+\\.(avif|webp|png)$`,
      );
      expect(
        await logo.evaluate((node) => getComputedStyle(node).maskImage),
      ).toMatch(/image-set\(/);
      await expect
        .poll(() =>
          [...responses].some(
            ([url, status]) => pattern.test(url) && status === 200,
          ),
        )
        .toBe(true);
    }
  });

  test.describe(`${renderPath.name} at twice the pixels`, () => {
    // A logo's thinnest strokes still have fully painted pixels to read.
    test.use({ deviceScaleFactor: 2 });

    test("paints every university logo in one solid, opaque mark colour on its plate, light card and dark", async ({
      page,
    }) => {
      await openCourses(page, renderPath.path);
      const surfaces = new Set<string>();
      for (const [index, course] of courses.entries()) {
        const logo = pane(page, course.title).getByRole("img", {
          name: `${course.university_name} logo`,
        });
        const { markColour, background } = await expectSolidMark(
          logo,
          `${course.id} ${course.university_id}`,
        );
        // On its light plate, in the plate's navy, whichever card it is on.
        expect(sameColour(markColour, hexColour(paletteTokens["--navy"]))).toBe(
          true,
        );
        expect(contrastRatio(markColour, background)).toBeGreaterThanOrEqual(3);
        surfaces.add(index % 2 === 1 ? "dark" : "light");
      }
      expect([...surfaces].sort()).toEqual(["dark", "light"]);
    });

    // llmlint: ignore[tests_mirror_real_usage] Proving the solid-mark check fails needs a mark the site never draws, so a real mark is restyled translucent and pale in place, measured through the same check, and restored.
    test("refuses a translucent or pale university logo", async ({ page }) => {
      await openCourses(page, renderPath.path);
      for (const course of courses)
        await expectSolidMarkFixturesRefused(
          pane(page, course.title).getByRole("img", {
            name: `${course.university_name} logo`,
          }),
          `${course.id} ${course.university_id}`,
        );
    });
  });

  test(`${renderPath.name} reads a dark pane in the on-dark tokens with its university on a light plate`, async ({
    page,
  }) => {
    await openCourses(page, renderPath.path);
    const dark = pane(page, "Debt and Money Markets");
    const light = pane(page, "Financial Modeling");
    const background = await computedColour(dark, "backgroundColor");
    await expect(
      dark.getByRole("heading", { level: 2, name: "Debt and Money Markets" }),
    ).toHaveCSS("color", "rgb(255, 255, 255)");
    // Every heading painted straight onto the dark card reads at 4.5:1
    // against it; a topic card's heading sits on that card's own light surface.
    const onDark = await dark.evaluate((card) =>
      [...card.querySelectorAll("h2, h3, h4")]
        .filter((heading) => {
          for (let at: Element | null = heading; at; at = at.parentElement) {
            if (at === card) return true;
            if (getComputedStyle(at).backgroundColor !== "rgba(0, 0, 0, 0)")
              return false;
          }
          return false;
        })
        .map((heading) => ({
          text: heading.textContent ?? "",
          colour: getComputedStyle(heading).color,
        })),
    );
    expect(onDark.map(({ text }) => text)).toEqual(
      expect.arrayContaining(["Debt and Money Markets", "Topics Covered"]),
    );
    for (const { text, colour } of onDark)
      expect(
        contrastRatio(parseCssColor(colour), background),
        text,
      ).toBeGreaterThanOrEqual(4.5);
    // Each icon on it is filled in a colour reading at 3:1 against it.
    const evaluation = await expectIcon(
      page,
      dark.locator(".course-evaluation"),
      "list-check",
    );
    expect(evaluation.background).toBe(
      `rgb(${background.slice(0, 3).join(", ")})`,
    );
    // The university's logo stands on a plate reading at 3:1 against the card.
    for (const card of [dark, light]) {
      const plate = card
        .getByRole("img", { name: /University of Florida logo/ })
        .locator(
          "xpath=ancestor::*[contains(@class, 'course-university-plate')]",
        );
      const plateFill = await computedColour(plate, "backgroundColor");
      expect(plateFill).toEqual([255, 255, 255, 1]);
    }
    expect(
      contrastRatio(
        await computedColour(
          dark
            .getByRole("img", { name: /University of Florida logo/ })
            .locator(
              "xpath=ancestor::*[contains(@class, 'course-university-plate')]",
            ),
          "backgroundColor",
        ),
        background,
      ),
    ).toBeGreaterThanOrEqual(3);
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
      sparseCourse.getByRole("region", {
        name: "Financial Management Lab topics",
      }),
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
    const topics = course.getByRole("region", {
      name: "Financial Modeling topics",
      exact: true,
    });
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

test.describe("topic card comparison", () => {
  const data = [
    {
      title: "Debt Analysis",
      children: [{ title: "Bonds" }, { title: "Yields" }],
    },
    { title: "Debt Portfolio Management" },
  ];

  test("match the data's topics and child topics in order", () => {
    expect(
      topicMismatches(
        "Debt",
        [
          { title: "Debt Analysis", children: ["Bonds", "Yields"] },
          { title: "Debt Portfolio Management", children: [] },
        ],
        data,
      ),
    ).toEqual([]);
  });

  test("refuse a reordered or missing child topic, and a missing card", () => {
    expect(
      topicMismatches(
        "Debt",
        [
          { title: "Debt Analysis", children: ["Yields", "Bonds"] },
          { title: "Debt Portfolio Management", children: [] },
        ],
        data,
      ),
    ).toEqual([
      'Debt: the "Debt Analysis" card lists ["Yields","Bonds"], not the data\'s ["Bonds","Yields"]',
    ]);
    expect(
      topicMismatches(
        "Debt",
        [
          { title: "Debt Analysis", children: ["Bonds"] },
          { title: "Debt Portfolio Management", children: [] },
        ],
        data,
      ),
    ).toHaveLength(1);
    expect(
      topicMismatches(
        "Debt",
        [{ title: "Debt Analysis", children: ["Bonds", "Yields"] }],
        data,
      ),
    ).toEqual([
      'Debt: renders the topic cards ["Debt Analysis"], not the data\'s ["Debt Analysis","Debt Portfolio Management"]',
    ]);
  });
});
