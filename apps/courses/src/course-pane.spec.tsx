import type { Course } from "@site/data-access-core";
import { courses } from "@site/data-access-courses";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { CoursePane } from "./course-pane";

function courseById(id: string): Course {
  const course = courses.find((candidate) => candidate.id === id);
  if (!course) throw new Error(`The CV no longer records the ${id} course`);
  return course;
}

function card() {
  return screen.getByRole("article");
}

test("titles a course, shows its code, and reads out how it was rated", () => {
  render(<CoursePane course={courseById("FIN-4934")} dark={false} />);

  expect(
    within(card()).getByRole("heading", {
      level: 2,
      name: "Financial Modeling",
    }),
  ).toBeInTheDocument();
  // The CV stores the code with a hyphen; a reader sees the spoken form.
  expect(within(card()).getByText("FIN 4934")).toBeInTheDocument();
  expect(
    within(card()).getByText(/Financial modeling course which focuses/),
  ).toBeInTheDocument();
  expect(within(card()).getByText("Evaluations")).toBeInTheDocument();
  expect(within(card()).getByText("4.5")).toBeInTheDocument();
  expect(within(card()).getByText("/5")).toBeInTheDocument();
});

test("lists the terms the course has been taught in", () => {
  render(<CoursePane course={courseById("FIN-4934")} dark={false} />);

  const periods = within(card()).getByRole("list", { name: "Periods taught" });
  expect(
    within(periods)
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual(["Fall 2019", "Spring 2020", "Fall 2020"]);
});

test("names the university and where it teaches the course", () => {
  render(<CoursePane course={courseById("FIRE-311")} dark={false} />);

  expect(
    within(card()).getByText("Virginia Commonwealth University"),
  ).toBeInTheDocument();
  expect(within(card()).getByText("Richmond, VA")).toBeInTheDocument();
  // The university's own logo, recovered from the CV, stands on its light
  // plate and is named for a reader.
  const logo = within(card()).getByRole("img", {
    name: "Virginia Commonwealth University logo",
  });
  // Drawn as a mask of this remote's own derivatives, in the plate's colour.
  expect(logo.getAttribute("style")).toMatch(/image-set\(.*logo-vcu-136/);
  // At the height logos.ts gives it, its one source.
  expect(logo.style.height).toBe("40px");
  expect(logo).toHaveClass("course-university-logo");
  expect(logo.closest(".course-university-plate")).not.toBeNull();
});

test("shows no logo for a university the CV gives none", () => {
  const course = { ...courseById("FIRE-311"), university_id: "fsu" };
  render(<CoursePane course={course} dark={false} />);

  expect(within(card()).queryByRole("img")).not.toBeInTheDocument();
  expect(
    within(card()).getByText("Virginia Commonwealth University"),
  ).toBeInTheDocument();
});

test("marks the evaluations with the live site's tasks icon", () => {
  const { container } = render(
    <CoursePane course={courseById("FIN-4934")} dark={false} />,
  );

  const icon = container.querySelector(".course-evaluation svg");
  expect(icon).toHaveAttribute("data-icon", "list-check");
  expect(icon).toHaveAttribute("aria-hidden", "true");
});

test("says nothing about a rating the CV never recorded", () => {
  render(<CoursePane course={courseById("FIRE-311")} dark={false} />);

  expect(within(card()).queryByText("Evaluations")).not.toBeInTheDocument();
});

test("gathers the topics the course covers under their own heading", () => {
  render(<CoursePane course={courseById("FIN-4243")} dark={false} />);

  const topics = within(card()).getByRole("region", {
    name: "Debt and Money Markets topics",
  });
  expect(
    within(topics).getByRole("heading", { name: "Topics Covered" }),
  ).toBeInTheDocument();
  const course = courseById("FIN-4243");
  const cards = within(topics).getAllByRole("listitem", { name: /./ });
  expect(cards.map((item) => item.getAttribute("aria-labelledby"))).toEqual([
    "course-FIN-4243-topic-0",
    "course-FIN-4243-topic-1",
  ]);
  expect(
    within(topics)
      .getAllByRole("heading", { level: 4 })
      .map((heading) => heading.textContent),
  ).toEqual(["Debt Analysis", "Debt Portfolio Management"]);
  for (const topic of course.topics ?? []) {
    const children = within(topics).getByRole("list", {
      name: `${topic.title} topics`,
    });
    expect(children.tagName).toBe("OL");
    expect(
      within(children)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(topic.children?.map(({ title }) => title));
  }
});

test("shows a topic's icon only when its data carries one, and its children only when it has them", () => {
  const course: Course = {
    ...courseById("FIN-4243"),
    topics: [
      { title: "Iconic", logo_fa_icon_class_str: "fas fa-book" },
      { title: "Unknown icon", logo_fa_icon_class_str: "fas fa-rocket" },
      { title: "Plain", children: [] },
    ],
  };
  render(<CoursePane course={course} dark={false} />);

  const headings = screen.getAllByRole("heading", { level: 4 });
  expect(headings.map((heading) => heading.textContent)).toEqual([
    "Iconic",
    "Unknown icon",
    "Plain",
  ]);
  expect(headings[0]?.querySelector("svg")).toHaveAttribute(
    "data-icon",
    "book",
  );
  expect(headings[1]?.querySelector("svg")).toBeNull();
  expect(headings[2]?.querySelector("svg")).toBeNull();
  expect(screen.queryAllByRole("list", { name: / topics$/ })).toHaveLength(0);
});

test("offers the course website when the CV publishes one", () => {
  render(<CoursePane course={courseById("FIN-4934")} dark={false} />);

  expect(within(card()).getByRole("link", { name: "Website" })).toHaveAttribute(
    "href",
    "https://nickderobertis.github.io/fin-model-course",
  );
});

test("files the syllabus behind a disclosure a reader has to open", () => {
  render(<CoursePane course={courseById("FIN-4934")} dark={false} />);

  // The card is long enough already, so the syllabus arrives collapsed and the
  // reader opens it by the course's own name.
  const [syllabus] = within(card()).getAllByRole("group");
  if (!syllabus)
    throw new Error("The course card files no syllabus disclosure");
  const opener = within(card()).getByText("Explore Financial Modeling details");
  expect(syllabus).not.toHaveAttribute("open");

  fireEvent.click(opener);

  expect(syllabus).toHaveAttribute("open");
  expect(
    within(syllabus).getByRole("heading", {
      name: "About this course",
    }),
  ).toBeInTheDocument();
});

test("offers no disclosure for a course with no syllabus behind it", () => {
  render(<CoursePane course={courseById("FIN-4243")} dark={false} />);

  expect(within(card()).queryByRole("group")).not.toBeInTheDocument();
});

test("draws a dark pane in the on-dark tokens", () => {
  const { container: light } = render(
    <CoursePane course={courseById("FIN-4243")} dark={false} />,
  );
  const { container: dark } = render(
    <CoursePane course={courseById("FIN-4243")} dark />,
  );

  expect(light.querySelector("article")?.className).not.toContain(
    "course-card-dark",
  );
  expect(dark.querySelector("article")?.className).toContain(
    "course-card-dark",
  );
});

test("still reads as a card for a course the CV has only titled", () => {
  render(
    <CoursePane
      course={{ id: "FIN-0006", title: "A newly announced course" }}
      dark={false}
    />,
  );

  expect(
    within(card()).getByRole("heading", {
      level: 2,
      name: "A newly announced course",
    }),
  ).toBeInTheDocument();
  expect(within(card()).getByText("FIN 0006")).toBeInTheDocument();
  expect(
    within(card()).queryByRole("list", { name: "Periods taught" }),
  ).not.toBeInTheDocument();
  expect(within(card()).queryByRole("link")).not.toBeInTheDocument();
  expect(within(card()).queryByRole("region")).not.toBeInTheDocument();
});

test("rates a course out of five when the CV records no maximum", () => {
  render(
    <CoursePane
      course={{
        id: "FIN-0007",
        title: "A course rated against no stated maximum",
        evaluation_score: 9.1,
        university_name: "University of Florida",
      }}
      dark={false}
    />,
  );

  expect(within(card()).getByText("/5")).toBeInTheDocument();
  expect(within(card()).getByText("9.1")).toBeInTheDocument();
  // No location was recorded, so the university stands alone rather than
  // leaving an empty line beneath it.
  expect(within(card()).getByText("University of Florida")).toBeInTheDocument();
  expect(card().querySelector(".course-location")).not.toBeInTheDocument();
});

test("closes with the software the course is taught with, as the live site did", () => {
  render(<CoursePane course={courseById("FIN-4934")} dark={false} />);

  const software = within(card()).getByRole("region", {
    name: "View related software",
  });
  expect(
    within(software)
      .getAllByRole("heading", { level: 4 })
      .map((heading) => heading.textContent),
  ).toEqual([
    "Financial Modeling Course",
    "Python Financial Statement Tools",
    "Python Sensitivity Analysis",
  ]);
});

test("shows no related software for a course that names none", () => {
  render(<CoursePane course={courseById("FIN-4243")} dark />);

  expect(
    within(card()).queryByRole("region", { name: "View related software" }),
  ).not.toBeInTheDocument();
});
