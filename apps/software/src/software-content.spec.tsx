import { softwareProjects } from "@site/data-access-software";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import SoftwareContent from "./software-content";

test("gives every project the CV publishes its own card", () => {
  render(<SoftwareContent />);

  const grid = screen.getByRole("region", { name: "Software projects" });
  expect(within(grid).getAllByRole("article")).toHaveLength(
    softwareProjects.length,
  );
  expect(
    within(grid).getByRole("heading", { name: "Python Extends LaTeX" }),
  ).toBeInTheDocument();
});

test("shows the projects a host resolved rather than reading the CV again", () => {
  render(<SoftwareContent projects={softwareProjects.slice(0, 3)} />);

  expect(screen.getAllByRole("article")).toHaveLength(3);
});

test("reports a portfolio with nothing in it as a status", () => {
  render(<SoftwareContent projects={[]} />);

  expect(
    within(screen.getByRole("status")).getByRole("heading", {
      name: "No software projects to show",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("article")).not.toBeInTheDocument();
});
