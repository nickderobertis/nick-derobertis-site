import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import ResearchSkeleton from "./skeleton";

test("announces busy loading research without claiming any of it", () => {
  render(<ResearchSkeleton />);

  expect(
    screen.getByRole("status", { name: "Loading research" }),
  ).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
});
