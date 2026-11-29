import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { SoftwareState } from "./software-state";

test("interrupts with an alert when the projects could not be loaded", () => {
  render(<SoftwareState state="error" />);

  expect(
    within(screen.getByRole("alert")).getByRole("heading", {
      name: "Software projects are unavailable",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

test("reports an empty portfolio as a status rather than a failure", () => {
  render(<SoftwareState state="empty" />);

  expect(
    within(screen.getByRole("status")).getByText(
      "New open-source work will appear here.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
