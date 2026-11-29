import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import BioSkeleton from "./skeleton";

test("announces busy loading the biography without claiming any of it", () => {
  render(<BioSkeleton />);

  expect(
    screen.getByRole("status", { name: "Loading biography" }),
  ).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
});
