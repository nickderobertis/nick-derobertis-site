import { research } from "@site/data-access-research";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import ResearchContent from "./research-content";

test("groups the committed research under its two statuses", () => {
  render(<ResearchContent />);

  expect(
    within(screen.getByRole("region", { name: "Working Papers" })).getAllByRole(
      "article",
    ),
  ).toHaveLength(4);
  expect(
    within(
      screen.getByRole("region", { name: "Works in Progress" }),
    ).getAllByRole("article"),
  ).toHaveLength(5);
});

test("alternates its panes light and dark down the whole page", () => {
  const { container } = render(<ResearchContent />);

  const dark = [...container.querySelectorAll("article")].map((pane) =>
    pane.classList.contains("research-project-dark"),
  );
  expect(dark).toEqual([
    false,
    true,
    false,
    true,
    false,
    true,
    false,
    true,
    false,
  ]);
});

test("reports research with no projects as empty", () => {
  render(<ResearchContent research={{ ...research, projects: [] }} />);

  expect(
    screen.getByRole("heading", { name: "No research projects yet" }),
  ).toBeInTheDocument();
});

test("reports research the CV omits entirely as empty too", () => {
  render(<ResearchContent research={{}} />);

  expect(screen.queryByRole("region")).not.toBeInTheDocument();
});
