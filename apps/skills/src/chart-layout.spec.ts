import type { SkillTreeNode } from "@site/data-access-skills";
import { buildSkillTree, skills } from "@site/data-access-skills";
import { expect, test } from "vitest";
import { point } from "./chart-geometry";
import {
  anchorOf,
  ease,
  FULL,
  LINE,
  layoutChart,
  OUTER,
  OVERHANG,
  placeLabel,
  type Segment,
  splitFor,
  TOP_SPLIT,
  textEms,
  tween,
  ZOOMED_SPLIT,
  zoomInFrom,
  zoomOutFrom,
} from "./chart-layout";
import { CATEGORY_PAINT } from "./chart-palette";
import { must } from "./must";
import { chartCategories } from "./use-chart-model";

function node(
  id: string,
  title: string,
  children: SkillTreeNode[] = [],
): SkillTreeNode {
  return {
    children,
    experience: "Advanced",
    firstUsed: null,
    hours: null,
    id,
    level: 4,
    title,
  };
}

const flask = node("flask", "Flask");
const backEnd = node("back-end", "Back-End Development", [flask]);
const python = node("python", "Python");
const programming = node("programming", "Programming", [backEnd, python]);
const empty = node("presentation", "Presentation");
const categories = [programming, empty];

test("draws each category as a wedge and the skills inside it on the ring beyond", () => {
  const segments = layoutChart(categories, []);

  expect(segments.map((item) => [item.key, item.label, item.zoomable])).toEqual(
    [
      ["programming", "Programming category, 2 skills", true],
      ["programming/back-end", "Back-End Development, level 4", true],
      ["programming/python", "Python, level 4", false],
      ["presentation", "Presentation category, 0 skills", false],
      // An empty category still gets an outer segment, itself, which has nowhere
      // further to zoom.
      ["presentation/presentation", "Presentation, level 4", false],
    ],
  );
  const wedge = must(segments[0], "segment 0");
  expect([wedge.inner, wedge.outer, wedge.start]).toEqual([0, TOP_SPLIT, 0]);
  // Programming's two skills take two thirds of the circle, the empty
  // category's sliver the rest.
  expect(wedge.end).toBeCloseTo((FULL * 2) / 3);
  expect(segments[2]?.end).toBeCloseTo(wedge.end);
  expect(segments[4]?.end).toBeCloseTo(FULL);
  expect(wedge.fill).toBe(CATEGORY_PAINT[0]?.fill);
  expect(segments[1]?.fill).toBe(CATEGORY_PAINT[0]?.tint);
  expect(segments[3]?.fill).toBe(CATEGORY_PAINT[1]?.fill);
  expect(splitFor([])).toBe(TOP_SPLIT);
});

test("zoomed in, draws the zoomed node as the centre and its children around it", () => {
  const segments = layoutChart(categories, [programming, backEnd]);

  expect(segments.map((item) => [item.key, item.centre])).toEqual([
    ["programming/back-end", true],
    ["programming/back-end/flask", false],
  ]);
  const centre = must(segments[0], "segment 0");
  expect([centre.start, centre.end, centre.inner, centre.outer]).toEqual([
    0,
    FULL,
    0,
    ZOOMED_SPLIT,
  ]);
  expect(centre.label).toBe("Back-End Development, level 4");
  // A zoomed category is still announced as one.
  expect(layoutChart(categories, [programming])[0]?.label).toBe(
    "Programming category, 2 skills",
  );
  // Every level keeps the colour of the category it is inside.
  expect(centre.fill).toBe(CATEGORY_PAINT[0]?.fill);
  expect(segments[1]?.inner).toBe(ZOOMED_SPLIT);
  expect(segments[1]?.outer).toBe(OUTER);
  expect(splitFor([programming])).toBe(ZOOMED_SPLIT);
});

test("starts a zoom in from the span the zoomed segment had, and a zoom out stretched over the one it left", () => {
  const into = zoomInFrom(90, 180);
  expect([into(0), into(FULL / 2), into(FULL)]).toEqual([90, 135, 180]);
  const out = zoomOutFrom(90, 180);
  expect([out(0), out(90), out(135), out(180), out(300)]).toEqual([
    0,
    0,
    FULL / 2,
    FULL,
    FULL,
  ]);
});

test("moves every segment from where the zoom started to its resting place", () => {
  const ring = must(layoutChart(categories, [programming])[1], "segment 1");
  const from = zoomInFrom(0, 90);

  expect(tween(ring, from, TOP_SPLIT, ZOOMED_SPLIT, 0)).toEqual([
    0,
    45 * (ring.end / (FULL / 2)),
    TOP_SPLIT,
    OUTER,
  ]);
  expect(tween(ring, from, TOP_SPLIT, ZOOMED_SPLIT, 1)).toEqual([
    ring.start,
    ring.end,
    ZOOMED_SPLIT,
    OUTER,
  ]);
  const halfway = tween(ring, from, TOP_SPLIT, ZOOMED_SPLIT, 0.5);
  expect(halfway[2]).toBeCloseTo((TOP_SPLIT + ZOOMED_SPLIT) / 2);
  expect([ease(0), ease(0.25), ease(0.5), ease(1)]).toEqual([
    0, 0.0625, 0.5, 1,
  ]);
});

test("estimates wide letters wider than narrow ones", () => {
  expect(textEms("WM")).toBeGreaterThan(textEms("Ab"));
  expect(textEms("Ab")).toBeGreaterThan(textEms("il"));
});

/** Every corner of a placed label, in the chart's own units. */
function corners(item: Segment) {
  const place = placeLabel(item);
  if (!place) return null;
  const turn = (place.rotate * Math.PI) / 180;
  const height = place.size * LINE;
  const length = place.length + place.size * OVERHANG;
  return [-1, 1].flatMap((sx) =>
    [-1, 1].map((sy): [number, number] => {
      const dx = (sx * length) / 2;
      const dy = (sy * height) / 2;
      return [
        place.x + dx * Math.cos(turn) - dy * Math.sin(turn),
        place.y + dx * Math.sin(turn) + dy * Math.cos(turn),
      ];
    }),
  );
}

function inside(item: Segment, x: number, y: number) {
  const radius = Math.hypot(x - 250, y - 250);
  const angle =
    ((Math.atan2(y - 250, x - 250) * 180) / Math.PI + 90 + 360) % 360;
  return (
    radius <= item.outer &&
    radius >= item.inner &&
    (item.centre || (angle >= item.start && angle <= item.end))
  );
}

test("writes every name that fits inside its own segment, at every level of the real tree", () => {
  const tree = buildSkillTree(skills);
  const ordered = chartCategories(tree);
  const programmingNode = must(
    ordered.find((item) => item.id === "programming"),
    "the Programming category",
  );
  const views = [[], [programmingNode]];
  let labelled = 0;
  for (const view of views)
    for (const item of layoutChart(ordered, view)) {
      const box = corners(item);
      if (!box) continue;
      labelled++;
      for (const [x, y] of box) expect(inside(item, x, y), item.key).toBe(true);
    }
  expect(labelled).toBeGreaterThan(100);
});

test("writes a ring label along its radius, read left to right on both halves", () => {
  const right = layoutChart([node("a", "A", [node("b", "Left")])], []);
  const place = placeLabel(must(right[0], "segment 0"));
  expect(place?.rotate).toBeCloseTo(FULL / 2 - 90);
  const quarter: Segment = {
    ...must(right[1], "segment 1"),
    start: 60,
    end: 120,
  };
  expect(placeLabel(quarter)?.rotate).toBe(0);
  expect(placeLabel(quarter)?.size).toBe(12);
  // On the left half the text is turned the other way, so it is never upside down.
  expect(placeLabel({ ...quarter, start: 240, end: 300 })?.rotate).toBe(0);
  expect(placeLabel({ ...quarter, start: 200, end: 220 })?.rotate).toBe(-60);
});

test("leaves a name unwritten only when it cannot fit", () => {
  const sliver: Segment = {
    ...must(layoutChart(categories, [])[2], "segment 2"),
    start: 0,
    end: 0.2,
  };
  expect(placeLabel(sliver)).toBeNull();
  const tinyCentre: Segment = {
    ...must(layoutChart(categories, [programming])[0], "segment 0"),
    outer: 6,
  };
  expect(placeLabel(tinyCentre)).toBeNull();
  const longName: Segment = {
    ...must(layoutChart(categories, [programming])[0], "segment 0"),
    node: node("long", "Wm".repeat(60)),
  };
  expect(placeLabel(longName)).toBeNull();
  expect(
    placeLabel(must(layoutChart(categories, [programming])[0], "segment 0")),
  ).toMatchObject({
    x: 250,
    y: 250,
    rotate: 0,
    size: 18,
  });
});

test("anchors a label beside the middle of its segment's outer edge, or the centre's right edge", () => {
  const segments = layoutChart(categories, [programming]);
  expect(anchorOf(must(segments[0], "segment 0"))).toEqual(
    point(ZOOMED_SPLIT, 90),
  );
  const ring = must(segments[1], "segment 1");
  expect(anchorOf(ring)).toEqual(point(OUTER, (ring.start + ring.end) / 2));
});
