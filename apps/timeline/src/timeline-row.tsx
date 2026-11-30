import type { TimelineEntry } from "@site/data-access-timeline";
import { timelineOrganization } from "@site/data-access-timeline";
import type { LabelPlacement } from "./label-placement";
import { LANE_HEIGHT, ROW_CLEARANCE, TimelinePeriod } from "./timeline-period";

/**
 * One organisation's row, carrying every spell served there. The name is
 * written twice — in full and abbreviated — so the phone layout can swap to the
 * short form in CSS without the row losing what it says. As on the live site,
 * the name stands alone, with no icon beside it, and takes the whole label
 * column. Once its labels are placed, the row is as tall as the lanes they
 * took.
 */
export function TimelineRow({
  entries,
  finalYear,
  lanes,
  placements = {},
  selected,
  onSelect,
}: {
  entries: readonly TimelineEntry[];
  finalYear: number;
  lanes?: number | undefined;
  placements?: Readonly<Record<string, LabelPlacement>>;
  selected?: string | undefined;
  onSelect?: ((entry: TimelineEntry) => void) | undefined;
}) {
  // The grouping this row is built from only ever emits organisations it found
  // at least one entry under, so the row always has a record to name itself by.
  const first = entries[0] as TimelineEntry;
  return (
    <div
      className="timeline-row"
      style={
        lanes
          ? { minHeight: `${ROW_CLEARANCE + lanes * LANE_HEIGHT}px` }
          : undefined
      }
    >
      <span className="timeline-organization">
        <span className="timeline-organization-name timeline-wide">
          {timelineOrganization(first)}
        </span>
        <span className="timeline-organization-name timeline-compact">
          {timelineOrganization(first, true)}
        </span>
      </span>
      <div className="timeline-periods" data-row={first.organization}>
        {entries.map((entry) => (
          <TimelinePeriod
            entry={entry}
            finalYear={finalYear}
            key={entry.id}
            placement={placements[entry.id]}
            selected={entry.id === selected}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}
