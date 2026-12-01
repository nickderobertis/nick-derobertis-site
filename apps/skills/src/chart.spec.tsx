import type { SkillTree, SkillTreeNode } from "@site/data-access-skills";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Chart } from "./chart";
import { must } from "./must";

function node(
  id: string,
  title: string,
  children: SkillTreeNode[] = [],
): SkillTreeNode {
  return {
    children,
    experience: "High Aptitude",
    firstUsed: null,
    hours: null,
    id,
    level: 5,
    title,
  };
}

const flask = node("flask", "Flask");
const backEnd = node("back-end", "Back-End", [flask]);
const python = node("python", "Python", [backEnd]);
const rust = node("rust", "Rust");
const programming = node("programming", "Programming", [python, rust]);
const frameworks = node("frameworks", "Frameworks", [node("react", "React")]);
const presentation = node("presentation", "Presentation");
const tree: SkillTree = {
  children: [presentation, frameworks, programming],
  skillCount: 5,
  title: "Skills",
};

// Every zoom here lands at once, as it does for a visitor who asked for
// reduced motion; use-chart-model.spec.ts and the browser journeys cover the
// animation itself.
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The keyboard's buttons, one per drawn segment, by the name each announces. */
function segmentButtons() {
  return within(
    screen.getByRole("group", { name: "Chart segments" }),
  ).getAllByRole("button");
}

function segmentNames() {
  return segmentButtons().map((button) => button.getAttribute("aria-label"));
}

/** The drawn segment carrying `name` as its label. */
function drawn(name: string) {
  return must(
    screen
      .getByRole("img", { name: "Skills sunburst chart" })
      .querySelectorAll("g")[segmentNames().indexOf(name)],
    `the drawn segment ${name}`,
  );
}

function stats() {
  return screen.queryByRole("complementary", { name: "Skill stats" });
}

/**
 * Presses Enter on a control the way a keyboard visitor reaches it. jsdom
 * dispatches the key events but never runs a button's activation behaviour, so
 * the click a browser synthesises from Enter is dispatched here too;
 * apps/skills/e2e/chart-interactions.spec.ts presses real keys.
 */
function pressEnter(control: HTMLElement) {
  act(() => control.focus());
  fireEvent.keyDown(control, { key: "Enter" });
  fireEvent.click(control);
  fireEvent.keyUp(control, { key: "Enter" });
}

test("draws every category and every skill beneath it, each reachable from the keyboard", () => {
  render(<Chart tree={tree} />);

  expect(
    screen.getByRole("img", { name: "Skills sunburst chart" }),
  ).toHaveAttribute("data-graphic", "chart");
  // The most skills first, the tree's order between equals.
  expect(segmentNames()).toEqual([
    "Programming category, 2 skills",
    "Python, level 5",
    "Rust, level 5",
    "Presentation category, 0 skills",
    "Presentation, level 5",
    "Frameworks category, 1 skills",
    "React, level 5",
  ]);
  // One Tab stop for the whole chart.
  expect(segmentButtons().map((button) => button.tabIndex)).toEqual([
    0, -1, -1, -1, -1, -1, -1,
  ]);
});

test("writes each segment's name on it where it fits", () => {
  render(<Chart tree={tree} />);
  const chart = screen.getByRole("img", { name: "Skills sunburst chart" });

  expect(within(chart).getByText("Programming")).toHaveAttribute(
    "lengthAdjust",
    "spacingAndGlyphs",
  );
  expect(within(chart).getByText("Rust")).toBeInTheDocument();
});

test("zooms into a clicked segment and back out from its centre, through three levels", () => {
  render(<Chart tree={tree} />);

  fireEvent.click(drawn("Programming category, 2 skills"));
  expect(segmentNames()).toEqual([
    "Programming category, 2 skills",
    "Python, level 5",
    "Rust, level 5",
  ]);
  expect(screen.getByText(/^Programming expanded\./)).toBeInTheDocument();

  fireEvent.click(drawn("Python, level 5"));
  expect(segmentNames()).toEqual(["Python, level 5", "Back-End, level 5"]);
  fireEvent.click(drawn("Back-End, level 5"));
  expect(segmentNames()).toEqual(["Back-End, level 5", "Flask, level 5"]);

  // The centre zooms out one level at a time.
  fireEvent.click(drawn("Back-End, level 5"));
  expect(segmentNames()).toEqual(["Python, level 5", "Back-End, level 5"]);
  fireEvent.click(drawn("Python, level 5"));
  fireEvent.click(drawn("Programming category, 2 skills"));
  expect(segmentNames()).toHaveLength(7);
});

test("shows a hovered segment's facts beside it in its colour, and hides them as the pointer leaves", () => {
  render(<Chart tree={tree} />);
  const python = drawn("Python, level 5");

  fireEvent.pointerOver(python, { pointerType: "mouse" });
  expect(stats()).toHaveTextContent("Python");
  expect(stats()).toHaveTextContent("High Aptitude, level 5 of 5");
  expect(stats()?.style.backgroundColor).not.toBe("");

  fireEvent.pointerOut(python, { pointerType: "mouse" });
  expect(stats()).not.toBeInTheDocument();
});

test("turns the hover label off and back on from the toolbar", () => {
  render(<Chart tree={tree} />);
  const toggle = screen.getByRole("button", {
    name: "Show closest data on hover",
  });
  expect(toggle).toHaveAttribute("aria-pressed", "true");

  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-pressed", "false");
  fireEvent.pointerOver(drawn("Rust, level 5"), { pointerType: "mouse" });
  expect(stats()).not.toBeInTheDocument();

  fireEvent.click(toggle);
  expect(stats()).toHaveTextContent("Rust");
});

test("a tap zooms in and leaves the tapped segment's facts showing, where a hover would not", () => {
  render(<Chart tree={tree} />);
  const programmingSegment = drawn("Programming category, 2 skills");

  // A touch's own enter and leave show nothing; the tap's click does.
  fireEvent.pointerOver(programmingSegment, { pointerType: "touch" });
  expect(stats()).not.toBeInTheDocument();
  fireEvent.pointerDown(programmingSegment, { pointerType: "touch" });
  fireEvent.pointerOut(programmingSegment, { pointerType: "touch" });
  fireEvent.click(programmingSegment);

  expect(segmentNames()).toHaveLength(3);
  expect(stats()).toHaveTextContent("Programming");
});

test("moves between segments with the arrow keys and zooms with Enter and Escape", () => {
  render(<Chart tree={tree} />);
  const first = must(segmentButtons()[0], "segment button 0");
  act(() => first.focus());
  expect(stats()).toHaveTextContent("Programming");
  expect(document.querySelector(".segment-focus-ring")).not.toBeNull();

  fireEvent.keyDown(first, { key: "ArrowRight" });
  expect(segmentButtons()[1]).toHaveFocus();
  expect(segmentButtons()[1]?.tabIndex).toBe(0);
  fireEvent.keyDown(must(segmentButtons()[1], "segment button 1"), {
    key: "ArrowLeft",
  });
  expect(segmentButtons()[0]).toHaveFocus();
  fireEvent.keyDown(must(segmentButtons()[0], "segment button 0"), {
    key: "ArrowUp",
  });
  expect(segmentButtons()[6]).toHaveFocus();
  fireEvent.keyDown(must(segmentButtons()[6], "segment button 6"), {
    key: "ArrowDown",
  });
  expect(segmentButtons()[0]).toHaveFocus();
  fireEvent.keyDown(must(segmentButtons()[0], "segment button 0"), {
    key: "End",
  });
  fireEvent.keyDown(must(segmentButtons()[6], "segment button 6"), {
    key: "Home",
  });
  expect(segmentButtons()[0]).toHaveFocus();
  // Other keys are left to the browser.
  fireEvent.keyDown(must(segmentButtons()[0], "segment button 0"), {
    key: "a",
  });
  expect(segmentButtons()[0]).toHaveFocus();
  // Escape at the top has nowhere to go.
  fireEvent.keyDown(must(segmentButtons()[0], "segment button 0"), {
    key: "Escape",
  });
  expect(segmentNames()).toHaveLength(7);

  pressEnter(must(segmentButtons()[0], "segment button 0"));
  expect(segmentNames()).toHaveLength(3);
  // Focus follows into the new view, on its centre.
  expect(segmentButtons()[0]).toHaveFocus();

  fireEvent.keyDown(must(segmentButtons()[0], "segment button 0"), {
    key: "Escape",
  });
  expect(segmentNames()).toHaveLength(7);
  expect(segmentButtons()[0]).toHaveFocus();

  fireEvent.blur(must(segmentButtons()[0], "segment button 0"));
  expect(stats()).not.toBeInTheDocument();
  expect(document.querySelector(".segment-focus-ring")).toBeNull();
});

test("a leaf pressed from the keyboard keeps its view and its focus", () => {
  render(<Chart tree={tree} />);
  pressEnter(must(segmentButtons()[2], "segment button 2"));

  expect(segmentNames()).toHaveLength(7);
  expect(segmentButtons()[2]).toHaveFocus();
});

test("zooms into a category from its button and back out from the zoom-out button", () => {
  render(<Chart tree={tree} />);
  const explore = screen.getByRole("button", {
    name: "Explore Frameworks category",
  });
  act(() => explore.focus());
  expect(stats()).toHaveTextContent("Frameworks");

  pressEnter(explore);
  expect(segmentNames()).toEqual([
    "Frameworks category, 1 skills",
    "React, level 5",
  ]);
  const out = screen.getByRole("button", { name: "Zoom out from Frameworks" });
  expect(out).toHaveFocus();

  pressEnter(out);
  expect(segmentNames()).toHaveLength(7);
});
