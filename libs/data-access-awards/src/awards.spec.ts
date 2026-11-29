import type { Awards } from "@site/data-access-core";
import { cvDataClient } from "@site/data-access-core/bundled";
import { describe, expect, it } from "vitest";
import {
  buildAwardCards,
  calculateAwardsStats,
  selectedAwards,
  validateAwardsPresentation,
} from "./awards";

const awards: Awards = [
  {
    id: "finance-student-of-the-year",
    logo_fa_icon_class_str: "fas fa-pencil-alt",
    received_label: "2013",
    title: "Finance Student of the Year",
  },
  {
    details: "780 | 99.6 percentile",
    id: "graduate-management-admission-test-gmat-score",
    logo_svg_text: "<svg/>",
    received_label: "2014",
    title: "Graduate Management Admission Test (GMAT) Score",
  },
  { id: "not-selected", received_label: "2010-2019", title: "Another Award" },
];

describe("awards view models", () => {
  it("builds optional card parts and display values", () => {
    expect(buildAwardCards(awards)).toEqual([
      {
        id: "finance-student-of-the-year",
        title: "Finance Student of the Year",
        received: "2013",
        iconClass: "fas fa-pencil-alt",
        parts: ["Virginia Commonwealth University"],
      },
      {
        id: "graduate-management-admission-test-gmat-score",
        title: "Graduate Management Admission Test (GMAT)",
        received: "2014",
        logoSource:
          "cv:graduate-management-admission-test-gmat-score:logo_svg_text",
        parts: ["780 score", "99.6 percentile"],
      },
      {
        id: "not-selected",
        title: "Another Award",
        received: "2010-2019",
        parts: [],
      },
    ]);
    expect(
      buildAwardCards([
        {
          id: "dated",
          received_date: "2020-01-02",
          title:
            "CFA Global Investment Research Challenge – Global Semi-Finalist",
        },
        {
          details: "",
          id: "undated",
          title: "Warrington College of Business Ph.D. Student Teaching Award",
        },
      ]),
    ).toEqual([
      {
        id: "dated",
        title:
          "CFA Global Investment Research Challenge – Global Semi-Finalist",
        received: "2020-01-02",
        parts: [],
      },
      {
        id: "undated",
        title: "Warrington College of Business Ph.D. Student Teaching Award",
        received: "Date not listed",
        parts: [],
      },
    ]);
  });

  it("selects featured awards and calculates the date range", () => {
    expect(selectedAwards(awards).map(({ id }) => id)).toEqual([
      "graduate-management-admission-test-gmat-score",
      "finance-student-of-the-year",
    ]);
    expect(calculateAwardsStats(awards)).toEqual({
      total: 3,
      withExtraInfo: 1,
      firstYear: 2010,
      latestYear: 2019,
    });
    expect(calculateAwardsStats([])).toEqual({
      total: 0,
      withExtraInfo: 0,
      firstYear: null,
      latestYear: null,
    });
    expect(
      calculateAwardsStats([
        { id: "dated", received_date: "2020-01-02", title: "Dated" },
        { id: "unknown", title: "Unknown" },
      ]),
    ).toEqual({
      total: 2,
      withExtraInfo: 0,
      firstYear: 2020,
      latestYear: 2020,
    });
  });

  it("keeps presentation identifiers aligned with the real CV domain", () => {
    const domain = cvDataClient.domain("awards");
    expect(() => validateAwardsPresentation(domain)).not.toThrow();
    expect(selectedAwards(domain)).toHaveLength(4);
    expect(() => validateAwardsPresentation([])).toThrow(
      "Awards presentation references missing IDs",
    );
  });
});
