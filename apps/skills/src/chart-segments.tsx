import type { Segment } from "./chart-layout";
import { useRovingSegments } from "./use-roving-segments";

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
  const roving = useRovingSegments(segments, viewKey, onEscape);

  return (
    <fieldset
      ref={roving.group}
      aria-describedby={describedBy}
      className="chart-segments visually-hidden"
    >
      <legend>Chart segments</legend>
      {segments.map((item, index) => (
        <button
          type="button"
          key={item.key}
          tabIndex={index === roving.active ? 0 : -1}
          aria-label={item.label}
          onClick={() => {
            roving.activated(item);
            onActivate(item);
          }}
          onKeyDown={(event) => roving.onKeyDown(event, index)}
          onFocus={() => {
            roving.focused(index);
            onFocusChange(item.key);
          }}
          onBlur={() => onFocusChange(null)}
        />
      ))}
    </fieldset>
  );
}
