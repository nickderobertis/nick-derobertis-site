import type { TimelineEntry } from "@site/data-access-timeline";
import { timelineLabel, timelinePosition } from "@site/data-access-timeline";
import type { CSSProperties } from "react";
import { ENTRY_COLORS } from "./entry-colors";
import type { LabelPlacement, LabelText } from "./label-placement";
import { readableFill } from "./readable-fill";

/**
 * An inline style that also carries the custom properties the stylesheet reads.
 * React's own style type covers only the standard properties, so the custom
 * ones are declared here rather than smuggled past it; leaving one undefined
 * writes nothing, which is how an uncoloured entry keeps the CSS default.
 */
type PeriodStyle = CSSProperties & Record<`--${string}`, string | undefined>;

/*
 * The chart's vertical rhythm. timeline.css restates these for the layout it
 * draws before the labels are measured and for the line a label beside its bar
 * sets on, and layout-metrics.spec.ts holds every such restatement to them.
 */
/** The distance from a row's top to its first lane. */
export const LANE_TOP = 8;
/**
 * A lane's height, which is a bar's height and the line its label sets on.
 * Lanes touch, so each bar must itself be the 24px a target needs (WCAG 2.5.8).
 */
export const LANE_HEIGHT = 24;
/** How much taller a row is than its lanes: LANE_TOP above, the rest below. */
export const ROW_CLEARANCE = 18;

/**
 * One spell on the chart, placed and sized by its dates. Its accessible name
 * carries the whole record — role, organisation, and both dates — because the
 * bar itself only has room for a label, and a spell still running is read as
 * running to the present rather than as having no end. Where the bar shows its
 * role abbreviated, the name begins with that abbreviation too.
 *
 * The bar is a button: hovering it, tapping it, focusing it, or pressing Enter
 * or Space on it selects it, and the chart shows the selected spell in full.
 * It writes its role twice, in full and abbreviated, and `placement` says which
 * one shows and where; until a placement is measured the stylesheet picks one
 * by the viewport and keeps it inside the bar.
 */
export function TimelinePeriod({
  entry,
  finalYear,
  placement,
  selected = false,
  onSelect,
}: {
  entry: TimelineEntry;
  finalYear: number;
  placement?: LabelPlacement | undefined;
  selected?: boolean;
  onSelect?: ((entry: TimelineEntry) => void) | undefined;
}) {
  const start = timelinePosition(entry.start, finalYear);
  const end = entry.end ? timelinePosition(entry.end, finalYear) : 100;
  const color = ENTRY_COLORS[entry.id];
  const style: PeriodStyle = {
    "--period-color": color && readableFill(color),
    left: `${start}%`,
    // A spell shorter than the axis can resolve would otherwise be drawn as a
    // bar with no width at all.
    width: `${Math.max(2, end - start)}%`,
  };
  // Set rather than spread in, which this build target would compile to an
  // object-spread helper in the pane's chunk.
  if (placement) style.top = `${LANE_TOP + placement.lane * LANE_HEIGHT}px`;
  // A speech-input user names a control by what it shows, so a bar showing its
  // role abbreviated begins its name with that abbreviation (WCAG 2.5.3).
  const label = `${placement?.text === "short" ? `${timelineLabel(entry, true)}: ` : ""}${timelineLabel(entry)} at ${entry.organization}, ${entry.start} to ${entry.end ?? "present"}`;
  const select = () => onSelect?.(entry);
  const text = (which: LabelText) => (
    <span
      className={
        placement?.text === which && placement.side !== "inside"
          ? `timeline-period-label timeline-label-${placement.side}`
          : "timeline-period-label"
      }
      data-label={which}
    >
      {timelineLabel(entry, which === "short")}
    </span>
  );
  return (
    <button
      type="button"
      className="timeline-period"
      style={style}
      aria-label={label}
      aria-current={selected || undefined}
      data-entry={entry.id}
      data-text={placement?.text}
      data-side={placement?.side}
      onPointerEnter={select}
      onFocus={select}
      onClick={select}
    >
      {text("full")}
      {text("short")}
    </button>
  );
}
