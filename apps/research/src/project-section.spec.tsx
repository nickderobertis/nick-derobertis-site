import {
  buildResearchProjectModels,
  research,
} from "@site/data-access-research";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { ProjectSection } from "./project-section";

test("names its region by its heading and carries the alternation on", () => {
  const projects = buildResearchProjectModels(research, "work_in_progress");

  const { container } = render(
    <ProjectSection
      heading="Works in Progress"
      id="works-in-progress"
      projects={projects}
      before={4}
    />,
  );

  const region = screen.getByRole("region", { name: "Works in Progress" });
  expect(within(region).getAllByRole("article")).toHaveLength(projects.length);
  expect(
    container
      .querySelector("article")
      ?.classList.contains("research-project-dark"),
  ).toBe(false);
});

test("starts light when nothing came before it", () => {
  const { container } = render(
    <ProjectSection
      heading="Working Papers"
      id="working-papers"
      projects={buildResearchProjectModels(research, "working_paper")}
    />,
  );

  expect(
    [...container.querySelectorAll("article")].map((pane) =>
      pane.classList.contains("research-project-dark"),
    ),
  ).toEqual([false, true, false, true]);
});
