import type { Award, Awards } from "@site/data-access-core";

const SELECTED_AWARD_IDS: readonly string[] = [
  "warrington-college-of-business-ph-d-student-teaching-award",
  "cfa-global-investment-research-challenge-global-semi-finalist",
  "graduate-management-admission-test-gmat-score",
  "finance-student-of-the-year",
];

export interface AwardCardModel {
  readonly id: string;
  readonly title: string;
  readonly received: string;
  readonly parts: readonly string[];
  /** The Font Awesome class the CV names for the award's mark, if any. */
  readonly iconClass?: string;
  /**
   * The declared-original source of the award's own SVG mark,
   * `cv:<award id>:logo_svg_text`, when the CV carries one.
   */
  readonly logoSource?: string;
}

export interface AwardsStats {
  readonly total: number;
  readonly withExtraInfo: number;
  readonly firstYear: number | null;
  readonly latestYear: number | null;
}

interface AwardPresentation {
  readonly parts: readonly string[];
  readonly title?: string;
}

const AWARD_PRESENTATION: Readonly<Record<string, AwardPresentation>> = {
  "warrington-college-of-business-ph-d-student-teaching-award": {
    title: "Ph.D. Student Teaching Award",
    parts: ["University of Florida", "Warrington College of Business"],
  },
  "cfa-global-investment-research-challenge-global-semi-finalist": {
    title: "Global Semi-Finalist",
    parts: ["CFA Challenge", "CFA Institute"],
  },
  "graduate-management-admission-test-gmat-score": {
    title: "Graduate Management Admission Test (GMAT)",
    parts: [],
  },
  "finance-student-of-the-year": {
    parts: ["Virginia Commonwealth University"],
  },
  "warrington-finance-ph-d-research-grants": {
    parts: ["University of Florida", "Warrington College of Business"],
  },
  "alcoa-foundation-community-scholarship": {
    parts: ["Alcoa Foundation"],
  },
  "vcu-school-of-business-scholarship": {
    parts: ["Virginia Commonwealth University"],
  },
};

function awardParts(award: Award) {
  const parts = (award.details ?? "")
    .replaceAll("\\$", "$")
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean);
  return award.id === "graduate-management-admission-test-gmat-score" &&
    parts[0]
    ? [`${parts[0]} score`, ...parts.slice(1)]
    : parts;
}

export function buildAwardCards(awards: Awards): readonly AwardCardModel[] {
  return awards.map((award) => {
    const presentation = AWARD_PRESENTATION[award.id] ?? { parts: [] };
    return {
      id: award.id,
      title: presentation.title ?? award.title,
      received:
        award.received_label ?? award.received_date ?? "Date not listed",
      parts: [...awardParts(award), ...presentation.parts],
      ...(award.logo_fa_icon_class_str
        ? { iconClass: award.logo_fa_icon_class_str }
        : {}),
      ...(award.logo_svg_text
        ? { logoSource: `cv:${award.id}:logo_svg_text` }
        : {}),
    };
  });
}

export function selectedAwards(awards: Awards): Awards {
  const awardsById = new Map(awards.map((award) => [award.id, award]));
  return SELECTED_AWARD_IDS.flatMap((id) => {
    const award = awardsById.get(id);
    return award ? [award] : [];
  });
}

/** Fails when presentation identifiers drift from the validated awards domain. */
export function validateAwardsPresentation(awards: Awards): void {
  const ids = new Set(awards.map(({ id }) => id));
  const missing = [
    ...SELECTED_AWARD_IDS,
    ...Object.keys(AWARD_PRESENTATION),
  ].filter((id) => !ids.has(id));
  if (missing.length > 0)
    throw new Error(
      `Awards presentation references missing IDs: ${missing.join(", ")}`,
    );
}

export function calculateAwardsStats(awards: Awards): AwardsStats {
  const years = awards.flatMap(
    (award) =>
      (award.received_label ?? award.received_date ?? "")
        .match(/\d{4}/g)
        ?.map(Number) ?? [],
  );
  return {
    total: awards.length,
    withExtraInfo: awards.filter((award) => award.details).length,
    firstYear: years.length > 0 ? Math.min(...years) : null,
    latestYear: years.length > 0 ? Math.max(...years) : null,
  };
}
