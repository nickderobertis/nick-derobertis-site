import { type TimelineEntry, timeline } from "@site/data-access-timeline";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import {
  TimelineDetail,
  timelineDates,
  timelineMonth,
} from "./timeline-detail";

function entryFor(id: string): TimelineEntry {
  const entry = timeline.find((candidate) => candidate.id === id);
  if (!entry) throw new Error(`The CV no longer records the ${id} entry`);
  return entry;
}

test("writes a date as the live site does, by month and year", () => {
  expect(timelineMonth("2021-04-12")).toBe("Apr 2021");
  expect(timelineMonth("2022-12-31")).toBe("Dec 2022");
  expect(timelineMonth("2011-01-01")).toBe("Jan 2011");
});

test("writes a spell's dates as a range, running to the present when open", () => {
  expect(timelineDates(entryFor("carbon_health_senior"))).toBe(
    "Apr 2021 - Aug 2022",
  );
  expect(timelineDates(entryFor("spendoso_cto"))).toBe("Aug 2022 - Present");
});

test("shows a role's organisation, title, dates and every line of its description", () => {
  const entry = entryFor("carbon_health_senior");
  render(<TimelineDetail entry={entry} />);
  const panel = screen.getByRole("region", { name: "Timeline entry details" });

  expect(
    within(panel).getByRole("heading", {
      level: 3,
      name: "Carbon Health Technologies",
    }),
  ).toBeInTheDocument();
  expect(panel).toHaveTextContent("Senior Software Engineer");
  expect(panel).toHaveTextContent("Apr 2021 - Aug 2022");
  expect(
    within(panel)
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual("highlights" in entry ? entry.highlights : []);
  // Edged in the bar's own colour, darkened as the bar is for its label.
  expect(panel.style.borderLeftColor).toBe("rgb(154, 104, 14)");
});

test("lists nothing for a degree, which the CV gives no description", () => {
  render(
    <TimelineDetail
      entry={entryFor(
        "uf-ph-d-in-business-administration-finance-and-real-estate",
      )}
    />,
  );
  const panel = screen.getByRole("region", { name: "Timeline entry details" });

  expect(panel).toHaveTextContent(
    "Ph.D. in Business Administration - Finance and Real Estate",
  );
  expect(panel).toHaveTextContent("Aug 2014 - May 2021");
  expect(within(panel).queryByRole("list")).not.toBeInTheDocument();
});
