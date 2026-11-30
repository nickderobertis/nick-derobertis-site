import { describe, expect, it } from "vitest";
import { timeline } from "./data";
import {
  groupTimelineEntries,
  timelineFinalYear,
  timelineLabel,
  timelineOrganization,
  timelinePosition,
} from "./index";

describe("timeline shaping", () => {
  it("groups entries and derives display values", () => {
    const groups = groupTimelineEntries(timeline);
    const entry = timeline[0];
    expect(groups.length).toBeGreaterThan(0);
    expect(entry).toBeDefined();
    if (!entry) return;
    expect(timelineLabel(entry)).toBeTruthy();
    expect(timelineLabel(entry, true)).toBeTruthy();
    expect(timelineOrganization(entry)).toBe(entry.organization);
    expect(timelineOrganization(entry, true)).toBeTruthy();
    expect(timelineFinalYear(timeline, 2030)).toBeGreaterThanOrEqual(2030);
    expect(timelinePosition(entry.start, 2030)).toBeGreaterThanOrEqual(0);
    expect(timelinePosition("1900-01-01", 2030)).toBe(0);
    expect(timelinePosition("2200-01-01", 2030)).toBe(100);
    for (const item of timeline) {
      expect(timelineLabel(item)).toBeTruthy();
      expect(timelineLabel(item, true)).toBeTruthy();
      expect(timelineOrganization(item, true)).toBeTruthy();
    }
    const employment = timeline.find((item) => "title" in item);
    const education = timeline.find((item) => "degree" in item);
    expect(employment).toBeDefined();
    expect(education).toBeDefined();
    if (employment) {
      expect(
        timelineLabel({ ...employment, title_short: undefined }, true),
      ).toBe(employment.title);
      expect(
        timelineOrganization(
          { ...employment, organization_short: undefined },
          true,
        ),
      ).toBe(employment.organization);
    }
    if (education) {
      expect(
        timelineLabel({ ...education, short_degree: undefined }, true),
      ).toBe(education.degree);
      expect(
        timelineOrganization(
          { ...education, organization: "Virginia Commonwealth University" },
          true,
        ),
      ).toBe("VCU");
      expect(
        timelineOrganization(
          { ...education, organization: "Another University" },
          true,
        ),
      ).toBe("Another University");
    }
    expect(groupTimelineEntries([])).toEqual([]);
    expect(timelineFinalYear([], 2030)).toBe(2030);
  });
});

describe("groupTimelineEntries", () => {
  const rows = (entries: Parameters<typeof groupTimelineEntries>[0]) =>
    groupTimelineEntries(entries).map(([organization, spells]) => [
      organization,
      spells.map(({ id }) => id),
    ]);

  it("orders the committed timeline by start date, newest first, as the live site does", () => {
    expect(rows(timeline)).toEqual([
      ["Stealth Mode Startup", ["covariance_pm_eng"]],
      [
        "Carbon Health Technologies",
        ["carbon_health_staff", "carbon_health_senior"],
      ],
      ["Spendoso, LLC", ["spendoso_cto"]],
      ["Parliament Tutors", ["parliament_tutor"]],
      ["Claimfound, Inc.", ["claimfound_cto"]],
      [
        "University of Florida",
        ["uf-ph-d-in-business-administration-finance-and-real-estate", "uf_ga"],
      ],
      [
        "Virginia Commonwealth University",
        [
          "vcu_ga",
          "vcu-master-of-science-in-business-concentration-in-finance",
          "vcu-bachelor-of-science-in-business-concentration-in-finance",
        ],
      ],
      ["CNC Partners", ["cnc_managing_partner"]],
      ["Eastern Virginia Bankshares", ["evb_portfolio_analyst"]],
      ["Federal Reserve Board of Governors", ["frb_intern"]],
    ]);
  });

  // Built from real entries so every one is a record the schema accepts; only
  // the organisation, start date and id vary.
  const template = timeline.find((entry) => "title" in entry);
  if (!template) throw new Error("the committed timeline has no employment");
  const at = (id: string, organization: string, start: string) => ({
    ...template,
    id,
    organization,
    start,
  });

  it("places each organisation at its most recent entry, whatever the data's order", () => {
    expect(
      rows([
        at("a-old", "A", "2010-01-01"),
        at("b", "B", "2015-06-01"),
        at("a-new", "A", "2020-03-01"),
        at("c", "C", "2018-01-01"),
      ]),
    ).toEqual([
      ["A", ["a-new", "a-old"]],
      ["C", ["c"]],
      ["B", ["b"]],
    ]);
  });

  it("keeps the data's order for entries that start on the same day", () => {
    expect(
      rows([
        at("first", "First", "2014-08-15"),
        at("second", "Second", "2014-08-15"),
        at("first-again", "First", "2014-08-15"),
      ]),
    ).toEqual([
      ["First", ["first", "first-again"]],
      ["Second", ["second"]],
    ]);
    expect(
      rows([
        at("second", "Second", "2014-08-15"),
        at("first", "First", "2014-08-15"),
      ]).map(([organization]) => organization),
    ).toEqual(["Second", "First"]);
  });

  it("leaves the entries it was given in their order", () => {
    const given = [at("old", "A", "2010-01-01"), at("new", "B", "2020-01-01")];
    groupTimelineEntries(given);
    expect(given.map(({ id }) => id)).toEqual(["old", "new"]);
  });
});
