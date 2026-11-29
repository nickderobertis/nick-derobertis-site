import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import SoftwareSkeleton from "./skeleton";

test("announces busy loading projects without claiming any exist", () => {
  render(<SoftwareSkeleton />);

  const skeleton = screen.getByRole("status", { name: "Loading software" });
  expect(skeleton).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByRole("article")).not.toBeInTheDocument();
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
});
