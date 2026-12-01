import type { SkillTree, SkillTreeNode } from "@site/data-access-skills";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { Dropdowns } from "./dropdowns";

function node(
  id: string,
  title: string,
  children: SkillTreeNode[] = [],
  facts: Partial<SkillTreeNode> = {},
): SkillTreeNode {
  return {
    children,
    experience: "High Aptitude",
    firstUsed: null,
    hours: null,
    id,
    level: 5,
    title,
    ...facts,
  };
}

const flask = node("flask", "Flask", [], { level: 4, hours: 1225.4 });
const backEnd = node("back-end", "Back-End Development", [flask]);
const software = node("software", "Software Development", [backEnd]);
const tree: SkillTree = {
  children: [
    node("programming", "Programming", [software, node("python", "Python")]),
    node("frameworks", "Frameworks", [flask]),
    node("iot", "IoT", [], { level: 3 }),
  ],
  skillCount: 4,
  title: "Skills",
};

/**
 * A row that opens, by its name. A browser parts the name from the level
 * written after it with a space, because the level is set apart by layout;
 * jsdom lays nothing out, so it joins them, and either is accepted here.
 */
function branch(name: string) {
  return screen.getByRole("button", { name: new RegExp(`^${name} ?Level`) });
}

function topRows() {
  const list = screen.getByRole("list", { name: "Skills by category" });
  return within(list)
    .getAllByRole("listitem")
    .filter((item) => item.parentElement === list);
}

test("lists every category as a closed row, in the tree's order", () => {
  render(<Dropdowns tree={tree} />);

  expect(topRows().map((row) => row.textContent)).toEqual([
    "ProgrammingLevel 5 of 5.Hours not recorded, First use not recorded",
    "FrameworksLevel 5 of 5.Hours not recorded, First use not recorded",
    "IoTLevel 3 of 5.Hours not recorded, First use not recorded",
  ]);
  expect(branch("Programming")).toHaveAttribute("aria-expanded", "false");
  expect(branch("Programming")).not.toHaveAttribute("aria-controls");
  expect(screen.queryByText("Python")).not.toBeInTheDocument();
});

test("draws each row's level bar to its share of the five levels", () => {
  render(<Dropdowns tree={tree} />);

  const [programming, , iot] = topRows();
  expect(programming?.querySelector(".skill-level-bar > span")).toHaveStyle({
    width: "100%",
  });
  expect(iot?.querySelector(".skill-level-bar > span")).toHaveStyle({
    width: "60%",
  });
});

test("opens a row's children beneath it, and closes them again", () => {
  render(<Dropdowns tree={tree} />);

  fireEvent.click(branch("Programming"));

  const programming = branch("Programming");
  expect(programming).toHaveAttribute("aria-expanded", "true");
  const group = screen.getByRole("list", { name: "Programming skills" });
  expect(group).toHaveAttribute(
    "id",
    programming.getAttribute("aria-controls"),
  );
  expect(
    within(group)
      .getAllByRole("listitem")
      .map((item) => item.querySelector(".skill-row-name")?.textContent),
  ).toEqual(["Software Development", "Python"]);

  fireEvent.click(programming);

  expect(programming).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByText("Software Development")).not.toBeInTheDocument();
});

test("keeps several branches open at once, to any depth", () => {
  render(<Dropdowns tree={tree} />);

  fireEvent.click(branch("Programming"));
  fireEvent.click(branch("Software Development"));
  fireEvent.click(branch("Back-End Development"));
  fireEvent.click(branch("Frameworks"));

  for (const name of [
    "Programming",
    "Software Development",
    "Back-End Development",
    "Frameworks",
  ])
    expect(branch(name)).toHaveAttribute("aria-expanded", "true");
  // Flask is filed both under Back-End Development and under Frameworks, and
  // shows its own bar and hours in each place.
  expect(screen.getAllByText("Flask")).toHaveLength(2);
  expect(
    screen.getAllByText("Est. Hours: 1,225, First use not recorded"),
  ).toHaveLength(2);
});

test("shows a skill with nothing beneath it as a row rather than a control", () => {
  render(<Dropdowns tree={tree} />);

  fireEvent.click(branch("Programming"));

  expect(screen.getByText("Python")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /^Python/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /^IoT/ }),
  ).not.toBeInTheDocument();
});
