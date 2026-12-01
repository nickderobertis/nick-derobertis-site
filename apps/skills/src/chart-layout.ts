import type { SkillTreeNode } from "@site/data-access-skills";
import { point, WHOLE } from "./chart-geometry";
import { CATEGORY_PAINT, type CategoryPaint } from "./chart-palette";

// The chart's rings, in the units of its 500-unit square. At the top level the
// categories run from the centre out to `TOP_SPLIT` and their skills from there
// to `OUTER`; zoomed in, the zoomed node fills the centre out to `ZOOMED_SPLIT`.
export const TOP_SPLIT = 125;
export const ZOOMED_SPLIT = 145;
export const OUTER = 245;
/**
 * The degrees a full ring spans. A whole 360 would start and end an arc on the
 * same point, which SVG draws as nothing, so the ring stops just short of it.
 */
export const FULL = WHOLE;

/** One drawn segment of the sunburst, at its resting place. */
export interface Segment {
  /** The skills from the top of the tree down to this one, inclusive. */
  readonly path: readonly SkillTreeNode[];
  readonly node: SkillTreeNode;
  /** Unique in a view, and the same in every view the segment appears in. */
  readonly key: string;
  /** The node the chart is zoomed into, drawn as its centre. */
  readonly centre: boolean;
  /** One of the tree's top-level categories. */
  readonly category: boolean;
  /** Whether activating it zooms the chart into it. */
  readonly zoomable: boolean;
  readonly start: number;
  readonly end: number;
  readonly inner: number;
  readonly outer: number;
  readonly fill: string;
  readonly ink: string;
  /** What a screen reader calls the segment. */
  readonly label: string;
}

/** Where a segment is drawn: its start and end angles, then its inner and outer radii. */
export type Arc = readonly [
  start: number,
  end: number,
  inner: number,
  outer: number,
];

/**
 * The paint of the category drawn `index`th. The chart cycles through the
 * palette, so the index is always in range.
 */
function paintAt(index: number) {
  // A modulo of the palette's own length always lands on one of its entries.
  return CATEGORY_PAINT[index % CATEGORY_PAINT.length] as CategoryPaint;
}

export function keyOf(path: readonly SkillTreeNode[]) {
  return path.map((node) => node.id).join("/");
}

/**
 * A category's share of the top-level chart: the skills directly inside it,
 * and at least one, so an empty category is drawn as a sliver rather than as
 * nothing.
 */
export function share(category: SkillTreeNode) {
  return Math.max(1, category.children.length);
}

function segment(
  path: readonly SkillTreeNode[],
  node: SkillTreeNode,
  isCategory: boolean,
  centre: boolean,
  zoomable: boolean,
  geometry: Arc,
  fill: string,
  ink: string,
): Segment {
  return {
    path,
    node,
    key: keyOf(path),
    centre,
    category: isCategory,
    zoomable,
    start: geometry[0],
    end: geometry[1],
    inner: geometry[2],
    outer: geometry[3],
    fill,
    ink,
    label: isCategory
      ? `${node.title} category, ${node.children.length} skills`
      : `${node.title}, level ${node.level}`,
  };
}

/**
 * Every segment the chart draws when it is zoomed along `path` (empty at the
 * top level). At the top, each category is a wedge out from the centre, sized
 * by its share, with the skills one level inside it on the ring beyond; zoomed
 * in, the zoomed node is the centre and its children share the ring around it
 * equally. Every segment keeps its category's colour, so a visitor who zoomed in
 * still recognises where they are.
 */
export function layoutChart(
  categories: readonly SkillTreeNode[],
  path: readonly SkillTreeNode[],
): Segment[] {
  const segments: Segment[] = [];
  const root = path[0];
  const centre = path[path.length - 1];
  if (!root || !centre) {
    const total = categories.reduce((sum, item) => sum + share(item), 0);
    let cursor = 0;
    categories.forEach((category, index) => {
      const paint = paintAt(index);
      const span = (share(category) / total) * FULL;
      const start = cursor;
      cursor += span;
      const own = [category];
      segments.push(
        segment(
          own,
          category,
          true,
          false,
          category.children.length > 0,
          [start, start + span, 0, TOP_SPLIT],
          paint.fill,
          paint.ink,
        ),
      );
      // A category with nothing in it still gets an outer segment, itself, so
      // it reads as a category rather than as a gap.
      const children = category.children.length
        ? category.children
        : [category];
      children.forEach((child, childIndex) => {
        segments.push(
          segment(
            own.concat(child),
            child,
            false,
            false,
            child !== category && child.children.length > 0,
            [
              start + (span * childIndex) / children.length,
              start + (span * (childIndex + 1)) / children.length,
              TOP_SPLIT,
              OUTER,
            ],
            paint.tint,
            paint.tintInk,
          ),
        );
      });
    });
    return segments;
  }
  const paint = paintAt(Math.max(0, categories.indexOf(root)));
  segments.push(
    segment(
      path,
      centre,
      path.length === 1,
      true,
      true,
      [0, FULL, 0, ZOOMED_SPLIT],
      paint.fill,
      paint.ink,
    ),
  );
  const count = centre.children.length;
  centre.children.forEach((child, index) => {
    segments.push(
      segment(
        path.concat(child),
        child,
        false,
        false,
        child.children.length > 0,
        [
          (FULL * index) / count,
          (FULL * (index + 1)) / count,
          ZOOMED_SPLIT,
          OUTER,
        ],
        paint.tint,
        paint.tintInk,
      ),
    );
  });
  return segments;
}

/** The radius the rings split at for a view zoomed along `path`. */
export function splitFor(path: readonly SkillTreeNode[]) {
  return path.length ? ZOOMED_SPLIT : TOP_SPLIT;
}

/**
 * How a zoom moves the chart: for each angle in the new view, where it starts
 * the animation. Zooming in starts the new view squeezed into the span the
 * zoomed segment had; zooming out starts it stretched so the segment it left
 * fills the circle, which is what the visitor was looking at.
 */
export type AngleMap = (angle: number) => number;

export function zoomInFrom(start: number, end: number): AngleMap {
  return (angle) => start + ((end - start) * angle) / FULL;
}

export function zoomOutFrom(start: number, end: number): AngleMap {
  return (angle) =>
    Math.min(1, Math.max(0, (angle - start) / (end - start))) * FULL;
}

/** Cubic ease in and out, so a zoom starts and lands gently. */
export function ease(progress: number) {
  return progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
}

/**
 * Where a segment is drawn `progress` of the way through a zoom from `from`,
 * whose rings split at `fromSplit`, to its resting place in a view that splits
 * at `toSplit`.
 */
export function tween(
  item: Segment,
  from: AngleMap,
  fromSplit: number,
  toSplit: number,
  progress: number,
): Arc {
  const eased = ease(progress);
  const at = (angle: number) => {
    const begin = from(angle);
    return begin + (angle - begin) * eased;
  };
  const split = fromSplit + (toSplit - fromSplit) * eased;
  const radius = (value: number) => (value === toSplit ? split : value);
  return [at(item.start), at(item.end), radius(item.inner), radius(item.outer)];
}

/** Where a label is written on its segment, and at what size. */
export interface LabelPlacement {
  readonly x: number;
  readonly y: number;
  readonly rotate: number;
  readonly size: number;
  /** The length the text is drawn at, so no font can make it overflow. */
  readonly length: number;
}

const NARROW = "fijlrtI.,:;'|!()[] -/";
const WIDE = "mwMW@";

/**
 * A generous estimate of a name's width, in ems. The label is drawn at exactly
 * the width estimated here, so the estimate only decides how much the glyphs
 * are stretched or squeezed to it, never whether the text overflows.
 */
export function textEms(text: string) {
  let width = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text.charAt(index);
    if (NARROW.indexOf(char) >= 0) width += 0.32;
    else if (WIDE.indexOf(char) >= 0) width += 0.9;
    else if (char !== char.toLowerCase()) width += 0.7;
    else width += 0.58;
  }
  return width;
}

/**
 * The height a label's box takes, in ems. Browsers size a text box by its
 * font's ascent and descent, which Chromium measures at about 1.4em for the
 * site's sans-serif stack; this leaves room for a font a little taller.
 */
export const LINE = 1.5;
/**
 * The width beyond its drawn length a label's box can take, in ems: glyphs may
 * overhang the length the text is stretched to by their side bearings.
 */
export const OVERHANG = 0.2;
const PAD = 4;
const MIN_SIZE = 4.5;

/**
 * Where a ring segment's label of `extent` by `height` is drawn when centred
 * `centre` units out, or `null` when it would cross the segment's edges there.
 */
function fitsAt(item: Segment, centre: number, extent: number, height: number) {
  const middle = (item.start + item.end) / 2;
  const half = (((item.end - item.start) / 2) * Math.PI) / 180;
  const near = centre - extent / 2;
  const far = centre + extent / 2;
  const wide = half >= Math.PI / 2 || height / 2 <= near * Math.tan(half);
  if (
    !wide ||
    near < item.inner + PAD ||
    Math.hypot(far, height / 2) > item.outer - 1
  )
    return null;
  const at = point(centre, middle);
  return {
    x: at[0],
    y: at[1],
    rotate: middle > 180 ? middle - 270 : middle - 90,
  };
}

/**
 * Where a segment's name fits, at the largest size up to the segment's own
 * maximum, or `null` when even the smallest legible size does not fit. A ring
 * segment's name runs along its radius, read left to right on both halves of
 * the chart; the centre's runs across it.
 */
export function placeLabel(item: Segment): LabelPlacement | null {
  const ems = textEms(item.node.title);
  if (item.centre) {
    for (let size = 18; size >= MIN_SIZE; size -= 0.5) {
      const length = size * ems;
      const extent = length + size * OVERHANG;
      if (Math.hypot(extent / 2, (size * LINE) / 2) <= item.outer - PAD)
        return { x: 250, y: 250, rotate: 0, size, length };
    }
    return null;
  }
  for (let size = 12; size >= MIN_SIZE; size -= 0.5) {
    const length = size * ems;
    const extent = length + size * OVERHANG;
    const height = size * LINE;
    if (extent > item.outer - item.inner - 2 * PAD) continue;
    // Centred on the ring if it fits there, otherwise pushed out to where the
    // segment is widest.
    const placed =
      fitsAt(item, (item.inner + item.outer) / 2, extent, height) ??
      fitsAt(item, item.outer - PAD - extent / 2, extent, height);
    if (placed)
      return { x: placed.x, y: placed.y, rotate: placed.rotate, size, length };
  }
  return null;
}

/**
 * The point a segment's hover label is drawn beside: the middle of its outer
 * edge, or the right edge of the centre.
 */
export function anchorOf(item: Segment) {
  return point(item.outer, item.centre ? 90 : (item.start + item.end) / 2);
}
