import { type TimelineEntry, timeline } from "@site/data-access-timeline";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { TimelinePeriod } from "./timeline-period";

const entries = timeline;
// The axis the deployed pane draws reaches at least the current year, so every
// spell below is placed against the same span a visitor sees.
const FINAL_YEAR = 2026;

function entryFor(id: string): TimelineEntry {
  const entry = entries.find((candidate) => candidate.id === id);
  if (!entry) throw new Error(`The CV no longer records the ${id} entry`);
  return entry;
}

function renderPeriod(id: string) {
  render(<TimelinePeriod entry={entryFor(id)} finalYear={FINAL_YEAR} />);
  return screen.getByRole("button");
}

test("names a completed spell by its role, organisation, and both dates", () => {
  const period = renderPeriod(
    "uf-ph-d-in-business-administration-finance-and-real-estate",
  );

  expect(period).toHaveAccessibleName(
    "Ph.D. in Business Administration - Finance and Real Estate at University of Florida, 2014-08-15 to 2021-05-15",
  );
  // The bar has room for one label, so the full and abbreviated forms are both
  // written and the phone layout picks between them.
  expect(screen.getByText("Ph.D.")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Ph.D. in Business Administration - Finance and Real Estate",
    ),
  ).toBeInTheDocument();
});

test("reads a spell the CV leaves open as running to the present", () => {
  const period = renderPeriod("spendoso_cto");

  expect(period).toHaveAccessibleName(
    "Co-Founder and Chief Technology Officer at Spendoso, LLC, 2022-08-01 to present",
  );
  // The bar ends at the timeline's right edge. jsdom serializes each
  // percentage at its own precision, so the two are summed rather than one
  // compared as text against arithmetic on the other.
  expect(period.style.width).toMatch(/%$/);
  expect(
    Number.parseFloat(period.style.left) +
      Number.parseFloat(period.style.width),
  ).toBeCloseTo(100, 6);
});

test("keeps a spell too short to draw wide enough to see", () => {
  // A three-month internship is under a fiftieth of a fifteen-year axis, so
  // without a floor it would be drawn as a bar with no width at all.
  const period = renderPeriod("frb_intern");

  expect(Number.parseFloat(period.style.width)).toBe(2);
});

test("draws every spell the CV records in a colour of its own", () => {
  const colors = entries.map((entry) => {
    const { unmount } = render(
      <TimelinePeriod entry={entry} finalYear={FINAL_YEAR} />,
    );
    const color = screen
      .getByRole("button")
      .style.getPropertyValue("--period-color");
    unmount();
    return color;
  });

  expect(colors.filter(Boolean)).toHaveLength(entries.length);
});

test("selects its spell when hovered, focused, or pressed, with no native tooltip", () => {
  const entry = entryFor("carbon_health_senior");
  const selected: string[] = [];
  render(
    <TimelinePeriod
      entry={entry}
      finalYear={FINAL_YEAR}
      onSelect={(chosen) => selected.push(chosen.id)}
    />,
  );
  const period = screen.getByRole("button");

  fireEvent.pointerEnter(period);
  fireEvent.focus(period);
  fireEvent.click(period);

  expect(selected).toEqual([entry.id, entry.id, entry.id]);
  // The details below the chart supersede the browser's one-line tooltip.
  expect(period).not.toHaveAttribute("title");
  expect(period).not.toHaveAttribute("aria-current");
});

test("marks itself as the current spell while it is selected", () => {
  render(
    <TimelinePeriod
      entry={entryFor("carbon_health_senior")}
      finalYear={FINAL_YEAR}
      selected
    />,
  );

  expect(screen.getByRole("button")).toHaveAttribute("aria-current", "true");
});

test("sets the label its placement chose beside the bar, in its lane", () => {
  render(
    <TimelinePeriod
      entry={entryFor("carbon_health_senior")}
      finalYear={FINAL_YEAR}
      placement={{ text: "short", side: "left", lane: 2 }}
    />,
  );
  const period = screen.getByRole("button");

  expect(period).toHaveAttribute("data-text", "short");
  expect(period).toHaveAttribute("data-side", "left");
  expect(period.style.top).toBe("54px");
  // The abbreviation it shows leads its name, which still carries the record.
  expect(period).toHaveAccessibleName(
    "Senior Eng: Senior Software Engineer at Carbon Health Technologies, 2021-04-12 to 2022-08-31",
  );
  expect(screen.getByText("Senior Eng")).toHaveClass("timeline-label-left");
  expect(screen.getByText("Senior Software Engineer")).not.toHaveClass(
    "timeline-label-left",
  );
});

test("keeps a label that fits inside its bar there", () => {
  render(
    <TimelinePeriod
      entry={entryFor("parliament_tutor")}
      finalYear={FINAL_YEAR}
      placement={{ text: "full", side: "inside", lane: 0 }}
    />,
  );

  expect(
    screen.getByText("Tutor", { selector: '[data-label="full"]' }),
  ).toHaveClass("timeline-period-label", { exact: true });
  expect(screen.getByRole("button").style.top).toBe("8px");
});
