import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { CoursesState } from "./courses-state";

test("interrupts with an alert when the courses could not be loaded", () => {
  render(<CoursesState state="error" />);

  expect(
    within(screen.getByRole("alert")).getByRole("heading", {
      name: "Courses are unavailable",
    }),
  ).toBeInTheDocument();
});

test("reports no courses as a status rather than a failure", () => {
  render(<CoursesState state="empty" />);

  expect(
    within(screen.getByRole("status")).getByText(
      "Course information will appear here when it is available.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
