import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { Segment } from "./chart-layout";

/**
 * The keyboard's way onto every segment. The chart is one drawn image, which a
 * screen reader reads as a whole and nothing inside can take focus, so each
 * segment it shows also has a button here: one Tab stop for the chart, the
 * arrow keys to move between its segments, Enter to zoom into one, and Escape
 * to zoom back out. The buttons are not drawn; the chart draws the focus ring
 * on the segment the focused button names, and its label beside it.
 */
export function ChartSegments({
  segments,
  viewKey,
  describedBy,
  onActivate,
  onEscape,
  onFocusChange,
}: {
  segments: readonly Segment[];
  /** Changes whenever the chart zooms, so focus follows the keyboard into the new view. */
  viewKey: string;
  /** The id of the line saying how to use the chart from the keyboard. */
  describedBy: string;
  onActivate: (item: Segment) => void;
  onEscape: () => void;
  onFocusChange: (key: string | null) => void;
}) {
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

  return (
    <fieldset
      ref={group}
      aria-describedby={describedBy}
      className="chart-segments visually-hidden"
    >
      <legend>Chart segments</legend>
      {segments.map((item, index) => (
        <button
          type="button"
          key={item.key}
          tabIndex={index === active ? 0 : -1}
          aria-label={item.label}
          onClick={() => {
            followFocus.current = item.centre || item.zoomable;
            onActivate(item);
          }}
          onKeyDown={(event) => onKeyDown(event, index)}
          onFocus={() => {
            activeState[1](index);
            onFocusChange(item.key);
          }}
          onBlur={() => onFocusChange(null)}
        />
      ))}
    </fieldset>
  );
}
