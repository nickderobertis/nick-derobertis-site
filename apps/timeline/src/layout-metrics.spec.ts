import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { LABEL_GAP } from "./label-placement";
import { LANE_HEIGHT, LANE_TOP, ROW_CLEARANCE } from "./timeline-period";

/**
 * timeline.css lays the chart out before its labels are measured, and sets a
 * label beside its bar, with figures the placement and the lanes compute in
 * TypeScript. A stylesheet cannot import them, so this gate reads the shipped
 * stylesheet and fails when any figure it restates drifts from its source.
 */
const stylesheet = readFileSync(
  join(import.meta.dirname, "timeline.css"),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

/** The value one rule, found by its exact selector list, gives a property. */
function declared(selector: string, property: string): string | undefined {
  for (const [, selectors = "", body = ""] of stylesheet.matchAll(
    /([^{}]+)\{([^{}]*)\}/g,
  )) {
    if (selectors.replace(/\s+/g, " ").trim() !== selector) continue;
    for (const declaration of body.split(";")) {
      const [name, ...value] = declaration.split(":");
      if (name?.trim() === property) return value.join(":").trim();
    }
  }
  return undefined;
}

describe("timeline.css restates the chart's layout metrics", () => {
  test.each([
    [".timeline-period", "height", `${LANE_HEIGHT}px`],
    [".timeline-period", "top", `${LANE_TOP}px`],
    [".timeline-period:nth-child(even)", "top", `${LANE_TOP + LANE_HEIGHT}px`],
    [".timeline-row", "min-height", `${ROW_CLEARANCE + LANE_HEIGHT}px`],
    [
      ".timeline-row:has(.timeline-period:nth-child(even))",
      "min-height",
      `${ROW_CLEARANCE + 2 * LANE_HEIGHT}px`,
    ],
    [
      ".timeline-period[data-side] .timeline-label-right, .timeline-period[data-side] .timeline-label-left",
      "line-height",
      `${LANE_HEIGHT}px`,
    ],
    [
      ".timeline-period[data-side] .timeline-label-right",
      "left",
      `calc(100% + ${LABEL_GAP}px)`,
    ],
    [
      ".timeline-period[data-side] .timeline-label-left",
      "right",
      `calc(100% + ${LABEL_GAP}px)`,
    ],
  ])("%s sets %s to %s", (selector, property, value) => {
    expect(declared(selector, property)).toBe(value);
  });

  test("finds nothing for a rule the stylesheet does not have", () => {
    expect(declared(".timeline-missing", "height")).toBeUndefined();
    expect(declared(".timeline-period", "missing")).toBeUndefined();
  });
});
