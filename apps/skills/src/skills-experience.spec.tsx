import { buildSkillTree, skills } from "@site/data-access-skills";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { SkillsExperience } from "./skills-experience";

const tree = buildSkillTree(skills);

function pane() {
  return screen.getByRole("region", { name: "Skilled in…" });
}

test("introduces the CV's own tree by its counts", () => {
  render(<SkillsExperience tree={tree} />);

  expect(
    within(pane()).getByRole("heading", { level: 2, name: "Skilled in…" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      `Browse ${tree.skillCount} skills in ${tree.children.length} categories.`,
      { exact: false },
    ),
  ).toBeInTheDocument();
});

test("opens on the chart, with the dropdown browser one click away", () => {
  render(<SkillsExperience tree={tree} />);

  expect(
    screen.getByRole("img", { name: "Skills sunburst chart" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("region", { name: "Skills dropdown browser" }),
  ).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "View Dropdowns" }));

  expect(
    screen.getByRole("region", { name: "Skills dropdown browser" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("img", { name: "Skills sunburst chart" }),
  ).not.toBeInTheDocument();
});

test("takes a visitor back to the chart from the dropdown browser", () => {
  render(<SkillsExperience tree={tree} />);
  fireEvent.click(screen.getByRole("button", { name: "View Dropdowns" }));

  fireEvent.click(screen.getByRole("button", { name: "View Chart" }));

  expect(
    screen.getByRole("img", { name: "Skills sunburst chart" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("region", { name: "Skills dropdown browser" }),
  ).not.toBeInTheDocument();
});

test("names both browsers from the pane's own options panel", () => {
  render(<SkillsExperience tree={tree} />);

  const options = screen.getByRole("region", { name: "Skills options" });
  expect(
    within(options)
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent),
  ).toEqual(["View Chart", "View Dropdowns", "About this view"]);
});

test("keeps the live site's info marker, its two-paragraph note describing the view beside it", () => {
  render(<SkillsExperience tree={tree} />);

  const options = screen.getByRole("region", { name: "Skills options" });
  const marker = within(options).getByRole("button", {
    name: "About this view",
  });
  expect(marker).toHaveAccessibleDescription(
    /^Each segment is a skill, inside the category it is filed under\. .* please contact me\.$/,
  );
  expect(marker).not.toHaveAttribute("title");
  fireEvent.click(marker);
  expect(
    within(options).getByRole("tooltip").querySelectorAll("p"),
  ).toHaveLength(2);

  fireEvent.click(screen.getByRole("button", { name: "View Dropdowns" }));

  expect(marker).toHaveAccessibleDescription(
    "The bars represent a self-evaluation of skill level from 1 to 5, and each row's Est. Hours is the estimated time spent using that skill. For more information, such as relevant project experience, please contact me.",
  );
});

test("tells a visitor how to use whichever browser is showing", () => {
  render(<SkillsExperience tree={tree} />);
  expect(
    screen.getByText(/Click inner categories in the chart to zoom in and out/),
  ).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "View Dropdowns" }));

  expect(
    screen.getByText(/Click the dropdowns to see nested skills/),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Click inner categories/)).not.toBeInTheDocument();
});

test("is the anchor the carousel's skills link lands on", () => {
  render(<SkillsExperience tree={tree} />);

  expect(pane()).toHaveAttribute("id", "skills-pane");
});
