import { timeline } from "@site/data-access-timeline";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { TimelineChart } from "./timeline-chart";

const entries = timeline;

function chart() {
  return screen.queryByRole("region", {
    name: "Education and employment by year",
  });
}

function periodNames() {
  return screen
    .getAllByRole("button")
    .map((period) => period.getAttribute("aria-label"));
}

function filter(name: "Education" | "Employment") {
  return screen.getByRole("checkbox", { name });
}

test("draws every spell the CV records, grouped by organisation", () => {
  render(<TimelineChart entries={entries} />);

  expect(chart()).toBeInTheDocument();
  expect(periodNames()).toHaveLength(entries.length);
  expect(periodNames()).toContain(
    "Staff Software Engineer at Carbon Health Technologies, 2022-09-01 to present",
  );
  expect(periodNames()).toContain(
    "Ph.D. in Business Administration - Finance and Real Estate at University of Florida, 2014-08-15 to 2021-05-15",
  );
});

test("leaves only education showing when employment is filtered out", () => {
  render(<TimelineChart entries={entries} />);

  fireEvent.click(filter("Employment"));

  expect(periodNames()).toContain(
    "Ph.D. in Business Administration - Finance and Real Estate at University of Florida, 2014-08-15 to 2021-05-15",
  );
  expect(periodNames().join(" ")).not.toContain("Staff Software Engineer");
  // A graduate assistantship is employment served at a university, so it goes
  // with the employment filter rather than with the degree beside it.
  expect(periodNames().join(" ")).not.toContain("Graduate Assistant");
});

test("keeps academic alongside professional employment when education goes", () => {
  render(<TimelineChart entries={entries} />);

  fireEvent.click(filter("Education"));

  expect(periodNames()).toContain(
    "Graduate Assistant at University of Florida, 2014-08-15 to 2021-05-31",
  );
  expect(periodNames()).toContain(
    "Staff Software Engineer at Carbon Health Technologies, 2022-09-01 to present",
  );
  expect(periodNames().join(" ")).not.toContain("Ph.D.");
});

test("says so, rather than showing a blank chart, when no filter is left on", () => {
  render(<TimelineChart entries={entries} />);

  fireEvent.click(filter("Employment"));
  fireEvent.click(filter("Education"));

  expect(screen.getByRole("status")).toHaveTextContent(
    "No timeline entries match the selected filters.",
  );
  expect(chart()).not.toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

test("brings the history back when a visitor turns a filter on again", () => {
  render(<TimelineChart entries={entries} />);
  fireEvent.click(filter("Employment"));
  fireEvent.click(filter("Education"));

  fireEvent.click(filter("Education"));

  expect(chart()).toBeInTheDocument();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(periodNames().join(" ")).toContain("Ph.D.");
});

function details() {
  return screen.queryByRole("region", { name: "Timeline entry details" });
}

function bar(name: RegExp) {
  return screen.getByRole("button", { name });
}

test("opens a hovered spell's details below the chart and keeps them after", () => {
  const { container } = render(<TimelineChart entries={entries} />);
  expect(details()).not.toBeInTheDocument();

  fireEvent.pointerEnter(bar(/^Senior Software Engineer/));
  fireEvent.pointerLeave(bar(/^Senior Software Engineer/));

  expect(details()).toHaveTextContent("Carbon Health Technologies");
  expect(details()).toHaveTextContent("Apr 2021 - Aug 2022");
  expect(bar(/^Senior Software Engineer/)).toHaveAttribute(
    "aria-current",
    "true",
  );
  // llmlint: ignore[tests_mirror_real_usage] A polite live region has no role of its own to be found by; it is read by the attribute that makes it one.
  expect(container.querySelector('[aria-live="polite"]')).toHaveTextContent(
    "Showing Senior Software Engineer at Carbon Health Technologies",
  );
});

test("moves the details to whichever spell is focused or pressed next", () => {
  render(<TimelineChart entries={entries} />);

  fireEvent.focus(bar(/^Tutor/));
  expect(details()).toHaveTextContent("Parliament Tutors");

  fireEvent.click(bar(/^Managing Partner/));
  expect(details()).toHaveTextContent("CNC Partners");
  expect(bar(/^Tutor/)).not.toHaveAttribute("aria-current");
});

test("closes the details when a filter hides the selected spell", () => {
  render(<TimelineChart entries={entries} />);
  fireEvent.click(bar(/^Tutor/));

  fireEvent.click(filter("Employment"));

  expect(details()).not.toBeInTheDocument();
});
