import {
  buildSkillTree,
  type SkillTree,
  type SkillTreeNode,
  skills,
} from "@site/data-access-skills";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { must } from "./must";
import { chartCategories, useChartModel } from "./use-chart-model";

function node(id: string, children: SkillTreeNode[] = []): SkillTreeNode {
  return {
    children,
    experience: "Proficient",
    firstUsed: null,
    hours: null,
    id,
    level: 3,
    title: id,
  };
}

const deep = node("deep");
const group = node("group", [deep]);
const programming = node("programming", [group, node("rust")]);
const presentation = node("presentation");
const tree: SkillTree = {
  children: [presentation, programming],
  skillCount: 4,
  title: "Skills",
};

/** Asks the browser for reduced motion, as a visitor's system setting does. */
function reduceMotion(reduce: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query === "(prefers-reduced-motion: reduce)",
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function segment(
  result: { current: ReturnType<typeof useChartModel> },
  key: string,
) {
  return must(
    result.current.segments.find((item) => item.key === key),
    `the segment ${key}`,
  );
}

test("opens on the whole tree, at rest, with nothing shown", () => {
  const { result } = renderHook(() => useChartModel(tree));

  expect(result.current.path).toEqual([]);
  expect(result.current.centre).toBeNull();
  expect(result.current.zoom).toBeNull();
  expect(result.current.shown).toBeNull();
  expect(result.current.hoverOn).toBe(true);
  expect(result.current.categories).toEqual([programming, presentation]);
});

test("zooms through the tree level by level and back out the way it came", () => {
  reduceMotion(true);
  const { result } = renderHook(() => useChartModel(tree));

  act(() => result.current.activate(segment(result, "programming"), false));
  expect(result.current.centre).toBe(programming);
  act(() =>
    result.current.activate(segment(result, "programming/group"), false),
  );
  expect(result.current.path).toEqual([programming, group]);
  expect(result.current.segments.map((item) => item.key)).toEqual([
    "programming/group",
    "programming/group/deep",
  ]);
  // Reduced motion: every zoom lands at once.
  expect(result.current.zoom).toBeNull();

  // A segment with nothing inside it has nowhere to zoom.
  act(() =>
    result.current.activate(segment(result, "programming/group/deep"), false),
  );
  expect(result.current.path).toEqual([programming, group]);

  act(() =>
    result.current.activate(segment(result, "programming/group"), false),
  );
  expect(result.current.path).toEqual([programming]);
  act(() => result.current.zoomOut());
  act(() => result.current.zoomOut());
  expect(result.current.path).toEqual([]);
});

test("animates a zoom over several frames unless reduced motion is asked for", async () => {
  reduceMotion(false);
  const { result } = renderHook(() => useChartModel(tree));

  act(() => result.current.zoomInto(segment(result, "programming")));
  expect(result.current.zoom?.progress).toBe(0);
  const seen = new Set<number>();
  await waitFor(() => {
    if (result.current.zoom) seen.add(result.current.zoom.progress);
    expect(result.current.zoom).toBeNull();
  });
  // It passed through a view part of the way between the two.
  expect([...seen].some((progress) => progress > 0 && progress < 1)).toBe(true);
  expect(result.current.centre).toBe(programming);

  act(() => result.current.zoomOut());
  expect(result.current.zoom?.progress).toBe(0);
  await waitFor(() => expect(result.current.zoom).toBeNull());
  expect(result.current.centre).toBeNull();
});

test("animates without a media query to ask, as in a browser that has none", async () => {
  vi.stubGlobal("matchMedia", undefined);
  const { result } = renderHook(() => useChartModel(tree));

  act(() => result.current.zoomInto(segment(result, "programming")));
  expect(result.current.zoom).not.toBeNull();
  // A second zoom mid-flight starts the animation over.
  act(() => result.current.zoomOut());
  expect(result.current.zoom?.progress).toBe(0);
  await waitFor(() => expect(result.current.zoom).toBeNull());
});

test("shows the hovered segment over the focused one, and the focused over the tapped", () => {
  reduceMotion(true);
  const { result } = renderHook(() => useChartModel(tree));

  act(() => result.current.activate(segment(result, "programming/rust"), true));
  expect(result.current.shown?.key).toBe("programming/rust");
  act(() => result.current.setFocused("presentation"));
  expect(result.current.shown?.key).toBe("presentation");
  act(() => result.current.setHovered("programming"));
  expect(result.current.shown?.key).toBe("programming");

  // With hover labels off, the pointer shows nothing and the focus shows again.
  act(() => result.current.toggleHover());
  expect(result.current.hoverOn).toBe(false);
  expect(result.current.shown?.key).toBe("presentation");
  act(() => result.current.toggleHover());
  expect(result.current.shown?.key).toBe("programming");

  // A zoom moves everything, so what the pointer and the focus were on is let
  // go until they land somewhere again.
  act(() => result.current.zoomInto(segment(result, "programming")));
  expect(result.current.shown).toBeNull();
});

test("a tap zooms in and leaves the zoomed segment's facts showing, and zooming out clears them", () => {
  reduceMotion(true);
  const { result } = renderHook(() => useChartModel(tree));

  act(() => result.current.activate(segment(result, "programming"), true));
  expect(result.current.centre).toBe(programming);
  expect(result.current.shown?.key).toBe("programming");
  expect(result.current.shown?.centre).toBe(true);

  act(() => result.current.activate(segment(result, "programming"), true));
  expect(result.current.centre).toBeNull();
  expect(result.current.shown).toBeNull();
  // At the top, zooming out has nowhere to go.
  act(() => result.current.zoomOut());
  expect(result.current.path).toEqual([]);
});

test("draws the largest categories first, keeping the tree's order between equals", () => {
  const one = node("one", [node("a")]);
  const empty = node("empty");
  const three = node("three", [node("b"), node("c"), node("d")]);
  const ordered = chartCategories({
    children: [one, programming, empty, three],
    skillCount: 6,
    title: "Skills",
  });

  // An empty category takes the same single share as a one-skill category.
  expect(ordered.map((category) => category.id)).toEqual([
    "three",
    "programming",
    "one",
    "empty",
  ]);
});

// Drawn over the tree the CV data builds, the order is the live sunburst's.
test("places every category of the CV data's own tree in the live sunburst's order", () => {
  expect(
    chartCategories(buildSkillTree(skills)).map((category) => category.title),
  ).toEqual([
    "Frameworks",
    "Programming",
    "Dev-Ops",
    "Data Science",
    "Other",
    "Presentation",
    "IoT",
  ]);
});
