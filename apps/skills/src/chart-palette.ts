/** One category's paint: its own colour, the lighter tint its skills are drawn in, and the ink written on each. */
export interface CategoryPaint {
  readonly fill: string;
  readonly ink: string;
  readonly tint: string;
  readonly tintInk: string;
}

/**
 * The live sunburst's category colours, in the order the chart draws its
 * categories. A category's skills are drawn in its colour mixed 30% with
 * white, an opaque tint rather than a lowered opacity, so the colour a segment
 * shows is the colour its hover label is filled with, whatever it is drawn
 * over. Each ink is whichever of black and white contrasts more with the
 * colour it is written on. The table is written out rather than computed in
 * the page; chart-palette.spec.ts derives every tint and ink again with the
 * WCAG arithmetic and holds each pair to AA contrast.
 */
export const CATEGORY_PAINT: readonly CategoryPaint[] = [
  { fill: "#267bb5", ink: "#000000", tint: "#67a3cb", tintInk: "#000000" },
  { fill: "#ff7f0e", ink: "#000000", tint: "#ffa556", tintInk: "#000000" },
  { fill: "#2ca02c", ink: "#000000", tint: "#6bbd6b", tintInk: "#000000" },
  { fill: "#d62728", ink: "#ffffff", tint: "#e26869", tintInk: "#000000" },
  { fill: "#9467bd", ink: "#000000", tint: "#b495d1", tintInk: "#000000" },
  { fill: "#8c564b", ink: "#ffffff", tint: "#af8981", tintInk: "#000000" },
  { fill: "#df65b0", ink: "#000000", tint: "#e993c8", tintInk: "#000000" },
];
