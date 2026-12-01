import type { SkillTreeNode } from "@site/data-access-skills";
import { arc } from "./chart-geometry";
import { type Arc, type Segment, splitFor, tween } from "./chart-layout";
import type { Zoom } from "./use-chart-model";

/**
 * Where each segment is drawn this frame: at rest, its own arc; mid-zoom, the
 * arc tweened from where the previous view drew it, so the chart's shapes and
 * the keyboard's focus ring move together. Returns the SVG path for a segment.
 */
export function useSegmentGeometry(
  path: readonly SkillTreeNode[],
  zoom: Zoom | null,
) {
  const toSplit = splitFor(path);

  function geometry(item: Segment): Arc {
    return zoom
      ? tween(item, zoom.from, zoom.fromSplit, toSplit, zoom.progress)
      : [item.start, item.end, item.inner, item.outer];
  }

  return function draw(item: Segment) {
    const at = geometry(item);
    return arc(at[2], at[3], at[0], at[1]);
  };
}
