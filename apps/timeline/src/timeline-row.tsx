import type { TimelineEntry } from "@site/data-access-timeline";
import { timelineOrganization } from "@site/data-access-timeline";
import { TimelinePeriod } from "./timeline-period";

/**
 * One organisation's row, carrying every spell served there. The name is
 * written twice — in full and abbreviated — so the phone layout can swap to the
 * short form in CSS without the row losing what it says. The empty 32x32 slot
 * beside it is held for an icon of the organisation's kind, so adding one later
 * does not narrow the name.
 */
export function TimelineRow({
  entries,
  finalYear,
}: {
  entries: readonly TimelineEntry[];
  finalYear: number;
}) {
  // The grouping this row is built from only ever emits organisations it found
  // at least one entry under, so the row always has a record to name itself by.
  const first = entries[0] as TimelineEntry;
  return (
    <div className="timeline-row">
      <span className="timeline-organization">
        <span className="timeline-icon" aria-hidden="true" />
        <span className="timeline-organization-name timeline-wide">
          {timelineOrganization(first)}
        </span>
        <span className="timeline-organization-name timeline-compact">
          {timelineOrganization(first, true)}
        </span>
      </span>
      <div className="timeline-periods">
        {entries.map((entry) => (
          <TimelinePeriod entry={entry} finalYear={finalYear} key={entry.id} />
        ))}
      </div>
    </div>
  );
}
