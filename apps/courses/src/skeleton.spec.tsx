import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import CoursesSkeleton from "./skeleton";

test("announces busy loading courses without claiming any exist", () => {
  render(<CoursesSkeleton />);

  expect(
    screen.getByRole("status", { name: "Loading courses" }),
  ).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
});
