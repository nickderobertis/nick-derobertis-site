import { courses } from "@site/data-access-courses";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import CourseCollection from "./course-collection";

test("gives every course the CV records its own pane", () => {
  render(<CourseCollection />);

  const list = screen.getByRole("region", { name: "Course list" });
  expect(
    within(list)
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent),
  ).toEqual([
    "Financial Modeling",
    "Debt and Money Markets",
    "Financial Management Lab",
  ]);
});

test("alternates the panes' tone down the list", () => {
  const { container } = render(<CourseCollection courses={courses} />);

  expect(
    [...container.querySelectorAll("article")].map((card) =>
      card.className.includes("course-card-dark"),
    ),
  ).toEqual([false, true, false]);
});

test("shows the courses a host resolved rather than reading the CV again", () => {
  render(<CourseCollection courses={courses.slice(0, 1)} />);

  expect(screen.getAllByRole("article")).toHaveLength(1);
});

test("reports a catalogue with nothing in it as a status", () => {
  render(<CourseCollection courses={[]} />);

  expect(
    within(screen.getByRole("status")).getByRole("heading", {
      name: "No courses to show",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("article")).not.toBeInTheDocument();
});
