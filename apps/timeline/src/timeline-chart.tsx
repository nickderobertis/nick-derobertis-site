import type { Timeline } from "@site/data-access-core";
import { type TimelineEntry, timelineLabel } from "@site/data-access-timeline";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { Card } from "@site/design-system";
import { useRef, useState } from "react";
import { TimelineDetail } from "./timeline-detail";
import { TimelineFilters } from "./timeline-filters";
import { TimelineRow } from "./timeline-row";
import { useLabelPlacements } from "./use-label-placements";
import { useTimelineModel } from "./use-timeline-model";

/**
 * The filtered chart. Turning both filters off is a state a visitor can reach
 * in two clicks, so it is reported as a status rather than left as an empty
 * frame they cannot tell from a failure.
 *
 * Selecting a bar — by pointer, touch, or keyboard — opens its details below
 * the chart, and they stay on the last bar selected, as the live site's do,
 * until a filter hides that bar. Each selection is also announced politely.
 */
export function TimelineChart({ entries }: { entries: Timeline }) {
  const {
    education,
    employment,
    finalYear,
    groups,
    setEducation,
    setEmployment,
    years,
  } = useTimelineModel(entries);
  const rows = useRef<HTMLDivElement>(null);
  const { placements, lanes } = useLabelPlacements(
    rows,
    `${education}-${employment}`,
  );
  const [selectedId, setSelectedId] = useState<string>();
  const selected = groups
    .flatMap(([, group]) => group)
    .find((entry) => entry.id === selectedId);
  const select = (entry: TimelineEntry) => setSelectedId(entry.id);
  return (
    <Card
      as="section"
      className="timeline-card"
      aria-label="Timeline visualization"
    >
      <TimelineFilters
        education={education}
        employment={employment}
        onEducationChange={setEducation}
        onEmploymentChange={setEmployment}
      />
      {groups.length === 0 ? (
        <p className="timeline-empty" role="status">
          No timeline entries match the selected filters.
        </p>
      ) : (
        <section
          className="timeline-chart"
          aria-label="Education and employment by year"
        >
          <div className="timeline-rows" ref={rows}>
            {/* One rule per year, drawn behind every row's periods. */}
            <div className="timeline-grid" aria-hidden="true">
              {years.map((year, index) => (
                <i
                  key={year}
                  style={{ left: `${(index / years.length) * 100}%` }}
                />
              ))}
            </div>
            {groups.map(([name, group]) => (
              <TimelineRow
                entries={group}
                finalYear={finalYear}
                key={name}
                lanes={lanes[name]}
                placements={placements}
                selected={selected?.id}
                onSelect={select}
              />
            ))}
          </div>
          <div className="timeline-axis" aria-hidden="true">
            {years.map((year) => (
              <span key={year}>{year}</span>
            ))}
          </div>
        </section>
      )}
      <p className="visually-hidden" aria-live="polite">
        {selected
          ? `Showing ${timelineLabel(selected)} at ${selected.organization}`
          : ""}
      </p>
      {selected ? <TimelineDetail entry={selected} /> : null}
    </Card>
  );
}
