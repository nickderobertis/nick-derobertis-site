/** One category's paint: its own colour, the lighter tint its skills are drawn in, and the ink written on each. */
export interface CategoryPaint {
  readonly fill: string;
  readonly ink: string;
  readonly tint: string;
  readonly tintInk: string;
}

/**
 * The live sunburst's category colours, in the order the chart draws its
 * categories. The live chart draws a category's skills in its colour at 70%
 * opacity over the white page; here they are drawn in that colour mixed 30%
 * with white, an opaque tint that looks the same, so the colour a segment
 * shows is the colour its hover label is filled with, whatever it is drawn
 * over. Each ink is whichever of black and white contrasts more with the
 * colour it is written on. The table is written out rather than computed in
 * the page.
 */
// llmlint: ignore[contracts_have_one_source_or_a_drift_gate] The live site is the source of these colours and nothing in this repository generates them; chart-palette.spec.ts is the drift gate, holding every fill and its order to the committed live-site snapshot (apps/skills/e2e/fixtures/live-skill-rows.json, read through its schema-checked loader), each tint to that snapshot's leaf opacity, and each ink to the WCAG arithmetic at AA.
export const CATEGORY_PAINT: readonly CategoryPaint[] = [
  { fill: "#1f77b4", ink: "#ffffff", tint: "#62a0cb", tintInk: "#000000" },
  { fill: "#ff7f0e", ink: "#000000", tint: "#ffa556", tintInk: "#000000" },
  { fill: "#2ca02c", ink: "#000000", tint: "#6bbd6b", tintInk: "#000000" },
  { fill: "#d62728", ink: "#ffffff", tint: "#e26869", tintInk: "#000000" },
  { fill: "#9467bd", ink: "#000000", tint: "#b495d1", tintInk: "#000000" },
  { fill: "#8c564b", ink: "#ffffff", tint: "#af8981", tintInk: "#000000" },
  { fill: "#e377c2", ink: "#000000", tint: "#eba0d4", tintInk: "#000000" },
];
