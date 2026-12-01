import type { SkillTree, SkillTreeNode } from "@site/data-access-skills";
import { useEffect, useState } from "react";
import {
  type AngleMap,
  keyOf,
  layoutChart,
  type Segment,
  share,
  splitFor,
  zoomInFrom,
  zoomOutFrom,
} from "./chart-layout";

/** How long a zoom takes, near what the live Plotly sunburst's takes. */
export const ZOOM_MS = 750;

/**
 * The tree's categories in the order the chart draws them: largest share
 * first, as the live site's Plotly sunburst sorts its sectors by value, and in
 * the tree's own order between equals. The order is read from the CV data's
 * tree rather than listed, so it follows the data as it changes.
 */
export function chartCategories(tree: SkillTree) {
  return tree.children
    .slice()
    .sort((left, right) => share(right) - share(left));
}

/** A zoom in flight: where the new view starts, and how far it has come. */
export interface Zoom {
  /** Counts zooms, so one started mid-flight restarts the animation. */
  readonly id: number;
  readonly from: AngleMap;
  readonly fromSplit: number;
  readonly progress: number;
}

/** Whether the visitor asked their system for less motion. */
function reducedMotion() {
  return Boolean(
    typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
}

/**
 * The sunburst's state. `path` is the chain of nodes a visitor zoomed through,
 * empty at the top level, so zooming out always returns to the view they came
 * from even though a skill is filed under several parents. A segment's label is
 * shown for whichever of three things is set, in this order: the segment the
 * pointer is over (while hover labels are on), the one the keyboard is on, and
 * the one a touch last tapped, which nothing else would leave showing.
 */
export function useChartModel(tree: SkillTree) {
  const categories = chartCategories(tree);
  const pathState = useState<readonly SkillTreeNode[]>([]);
  const zoomState = useState<Zoom | null>(null);
  const hoveredState = useState<string | null>(null);
  const focusedState = useState<string | null>(null);
  const pinnedState = useState<string | null>(null);
  const hoverOnState = useState(true);
  const path = pathState[0];
  const zoom = zoomState[0];
  const setZoom = zoomState[1];
  const segments = layoutChart(categories, path);
  const animating = zoom !== null;
  const zoomId = zoom ? zoom.id : 0;

  useEffect(() => {
    if (zoomId === 0) return;
    let frame = 0;
    let began = -1;
    const step = (now: number) => {
      if (began < 0) began = now;
      const progress = Math.min(1, (now - began) / ZOOM_MS);
      setZoom((current) =>
        current === null || progress >= 1
          ? null
          : {
              id: current.id,
              from: current.from,
              fromSplit: current.fromSplit,
              progress,
            },
      );
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [zoomId]);

  function go(next: readonly SkillTreeNode[], from: AngleMap) {
    setZoom(
      reducedMotion()
        ? null
        : { id: zoomId + 1, from, fromSplit: splitFor(path), progress: 0 },
    );
    pathState[1](next);
    // What was under the pointer, the focus or the last tap has moved or gone;
    // whatever lands there next sets it again.
    hoveredState[1](null);
    focusedState[1](null);
    pinnedState[1](null);
  }

  /** Zooms into `item`, from where it is drawn now. */
  function zoomInto(item: Segment) {
    go(item.path, zoomInFrom(item.start, item.end));
  }

  /** Zooms out one level, to the view the visitor zoomed in from. */
  function zoomOut() {
    if (path.length === 0) return;
    const next = path.slice(0, -1);
    const leaving = keyOf(path);
    const left = layoutChart(categories, next).find(
      (item) => item.key === leaving,
      // The node being left is always drawn in the view one level out, since
      // that view is the one it was zoomed into from.
    ) as Segment;
    go(next, zoomOutFrom(left.start, left.end));
  }

  /**
   * What a click, tap or Enter on a segment does: the centre zooms out, a
   * segment with children zooms in, and a tap also leaves that segment's facts
   * showing, since a touch has no hover to show them.
   */
  function activate(item: Segment, touch: boolean) {
    if (item.centre) {
      zoomOut();
      return;
    }
    if (item.zoomable) zoomInto(item);
    if (touch) pinnedState[1](item.key);
  }

  const shownKey = animating
    ? null
    : ((hoverOnState[0] ? hoveredState[0] : null) ??
      focusedState[0] ??
      pinnedState[0]);
  const shown = segments.find((item) => item.key === shownKey) ?? null;

  return {
    activate,
    categories,
    centre: path[path.length - 1] ?? null,
    hoverOn: hoverOnState[0],
    path,
    segments,
    setFocused: focusedState[1],
    setHovered: hoveredState[1],
    shown,
    toggleHover: () => hoverOnState[1](!hoverOnState[0]),
    zoom,
    zoomInto,
    zoomOut,
  };
}
