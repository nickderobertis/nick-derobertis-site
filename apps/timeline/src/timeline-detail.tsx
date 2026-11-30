import type { TimelineEntry } from "@site/data-access-timeline";
import { timelineLabel } from "@site/data-access-timeline";
import { ENTRY_COLORS } from "./entry-colors";
import { readableFill } from "./readable-fill";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** An ISO `YYYY-MM-DD` date as the live site writes it: "Apr 2021". */
export function timelineMonth(date: string): string {
  return `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
}

/** A spell's dates in the live site's form, "Apr 2021 - Aug 2022". */
export function timelineDates(entry: TimelineEntry): string {
  return `${timelineMonth(entry.start)} - ${entry.end ? timelineMonth(entry.end) : "Present"}`;
}

/**
 * The selected spell in full, below the chart: where, what, when, and every
 * line of the role's description the CV records. It is edged in the bar's own
 * colour rather than filled with it, so its text keeps the card's contrast
 * whatever that colour is.
 */
export function TimelineDetail({ entry }: { entry: TimelineEntry }) {
  const color = ENTRY_COLORS[entry.id];
  // A degree carries no description, and a role always does.
  const highlights = "highlights" in entry ? entry.highlights : undefined;
  return (
    <section
      className="timeline-detail"
      aria-label="Timeline entry details"
      style={{ borderLeftColor: color && readableFill(color) }}
    >
      <h3>{entry.organization}</h3>
      <p className="timeline-detail-role">{timelineLabel(entry)}</p>
      <p className="timeline-detail-dates">{timelineDates(entry)}</p>
      {highlights?.length ? (
        <ul>
          {highlights.map((highlight) => (
            <li key={highlight}>{highlight}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
