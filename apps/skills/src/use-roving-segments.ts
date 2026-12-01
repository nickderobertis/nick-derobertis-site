import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { Segment } from "./chart-layout";

/**
 * Roving focus over the chart's segment buttons: one of them is the Tab stop,
 * the arrow keys, Home and End move between them, and Escape asks to zoom out.
 * After a zoom (a new `viewKey`) the Tab stop returns to the new view's first
 * segment, and focus follows it there if the keyboard caused the zoom.
 */
export function useRovingSegments(
  segments: readonly Segment[],
  viewKey: string,
  onEscape: () => void,
) {
  const activeState = useState(0);
  const active = Math.min(activeState[0], segments.length - 1);
  const group = useRef<HTMLFieldSetElement>(null);
  const followFocus = useRef(false);

  // After a zoom the keyboard starts again on the new view's first segment,
  // and keeps focus if it had it, rather than losing it with the old view.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the view's key is what this effect follows.
  useEffect(() => {
    activeState[1](0);
    if (!followFocus.current) return;
    followFocus.current = false;
    group.current?.querySelector("button")?.focus();
  }, [viewKey]);

  function move(to: number) {
    const next = (to + segments.length) % segments.length;
    activeState[1](next);
    group.current?.querySelectorAll("button")[next]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const keys: Record<string, () => void> = {
      ArrowRight: () => move(index + 1),
      ArrowDown: () => move(index + 1),
      ArrowLeft: () => move(index - 1),
      ArrowUp: () => move(index - 1),
      Home: () => move(0),
      End: () => move(segments.length - 1),
      Escape: () => {
        followFocus.current = Boolean(segments[0]?.centre);
        onEscape();
      },
    };
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }

  return {
    active,
    group,
    onKeyDown,
    /** Call when a segment is activated: focus follows it into a zoom it starts. */
    activated(item: Segment) {
      followFocus.current = item.centre || item.zoomable;
    },
    /** Call when a segment's button takes focus, so it becomes the Tab stop. */
    focused(index: number) {
      activeState[1](index);
    },
  };
}
