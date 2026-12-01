import type { SkillTreeNode } from "@site/data-access-skills";
import { type PointerEvent, useRef, useState } from "react";
import type { Segment } from "./chart-layout";
import type { useChartModel } from "./use-chart-model";

/**
 * How the drawn chart answers the pointer and the keyboard: which kind of
 * pointer last pressed it, so a tap can leave its segment's facts showing; the
 * hover label for a mouse or pen, never a touch; and the segment the keyboard
 * is on, whose focus ring is drawn while the chart is at rest.
 */
export function useChartPointer(model: ReturnType<typeof useChartModel>) {
  const pointer = useRef("mouse");
  // Indexed rather than destructured, as useChartModel's state is, so the
  // build adds no array-destructuring helper.
  const focusState = useState<string | null>(null);
  const focusKey = focusState[0];
  const ring = model.zoom
    ? null
    : (model.segments.find((item) => item.key === focusKey) ?? null);

  return {
    ring,
    /** On the chart's own pointerdown: remembers the kind of pointer. */
    pressed(event: PointerEvent) {
      pointer.current = event.pointerType;
    },
    entered(item: Segment, event: PointerEvent) {
      if (event.pointerType !== "touch") model.setHovered(item.key);
    },
    left(event: PointerEvent) {
      if (event.pointerType !== "touch") model.setHovered(null);
    },
    clicked(item: Segment) {
      model.activate(item, pointer.current === "touch");
    },
    /** The keyboard moved onto the segment keyed `key`, or off the chart. */
    focused(key: string | null) {
      focusState[1](key);
      model.setFocused(key);
    },
    explore(category: SkillTreeNode) {
      model.zoomInto(
        // The category buttons are only offered at the top level, where every
        // category is drawn as a segment keyed by its id.
        model.segments.find((item) => item.key === category.id) as Segment,
      );
    },
  };
}
