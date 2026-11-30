import { timeline } from "@site/data-access-timeline";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { TimelineRow } from "./timeline-row";

const entries = timeline;
const FINAL_YEAR = 2026;

function entriesAt(organization: string) {
  return entries.filter((entry) => entry.organization === organization);
}

test("gathers every spell served at one organisation onto a single row", () => {
  const vcu = entriesAt("Virginia Commonwealth University");

  render(<TimelineRow entries={vcu} finalYear={FINAL_YEAR} />);

  expect(
    screen
      .getAllByRole("article")
      .map((period) => period.getAttribute("aria-label")),
  ).toEqual(
    vcu.map(
      (entry) =>
        `${"degree" in entry ? entry.degree : entry.title} at ${entry.organization}, ${entry.start} to ${entry.end ?? "present"}`,
    ),
  );
});

test("writes the organisation's name in full and abbreviated", () => {
  render(
    <TimelineRow
      entries={entriesAt("Virginia Commonwealth University")}
      finalYear={FINAL_YEAR}
    />,
  );

  // The phone layout swaps to the short form in CSS, so both have to be written
  // for the row to keep saying who it belongs to at any width.
  expect(
    screen.getByText("Virginia Commonwealth University"),
  ).toBeInTheDocument();
  expect(screen.getByText("VCU")).toBeInTheDocument();
});

test("takes an employer's own short name rather than inventing one", () => {
  render(
    <TimelineRow entries={entriesAt("Spendoso, LLC")} finalYear={FINAL_YEAR} />,
  );

  expect(screen.getByText("Spendoso, LLC")).toBeInTheDocument();
  expect(screen.getByText("Spendoso")).toBeInTheDocument();
});

test("names each row by its organisation alone, with no icon beside it", () => {
  for (const kind of ["education", "professional_employment"]) {
    const { container, unmount } = render(
      <TimelineRow
        entries={entries.filter((entry) => entry.kind === kind).slice(0, 1)}
        finalYear={FINAL_YEAR}
      />,
    );
    expect(container.querySelector("svg")).toBeNull();
    // llmlint: ignore[tests_mirror_real_usage] The label column's children are layout, not a role: what matters is that nothing but the two forms of the name sits in it.
    const label = container.querySelector(".timeline-organization");
    expect(
      [...(label?.children ?? [])].map((child) => child.className),
    ).toEqual([
      "timeline-organization-name timeline-wide",
      "timeline-organization-name timeline-compact",
    ]);
    unmount();
  }
});
