// The sunburst is drawn in a 500-unit square, so every ring is measured from
// its centre and 12 o'clock is the zero angle a reader expects.
const CENTRE = 250;

/**
 * The span at which a sector is the whole circle. A sector cannot start and
 * end on the same point, so a whole ring is drawn as one instead, with no seam
 * where its two straight edges would have met.
 */
export const WHOLE = 359.9;

/** A whole ring between two radii, or a disc when the inner one is zero. */
function ring(inner: number, outer: number) {
  const circle = (radius: number, sweep: number) =>
    `M ${CENTRE} ${CENTRE - radius} A ${radius} ${radius} 0 1 ${sweep} ${CENTRE} ${CENTRE + radius} A ${radius} ${radius} 0 1 ${sweep} ${CENTRE} ${CENTRE - radius} Z`;
  return inner > 0
    ? `${circle(outer, 1)} ${circle(inner, 0)}`
    : circle(outer, 1);
}

/** The point on the chart at `radius` units from the centre, `angle` degrees clockwise from 12 o'clock. */
export function point(radius: number, angle: number): [number, number] {
  const radians = ((angle - 90) * Math.PI) / 180;
  return [
    CENTRE + radius * Math.cos(radians),
    CENTRE + radius * Math.sin(radians),
  ];
}

/**
 * The path for one sunburst sector: the wedge between two radii and two angles.
 * A sector wider than a half turn needs SVG's large-arc flag, or the renderer
 * draws the short way round and the sector collapses into its own complement.
 */
export function arc(inner: number, outer: number, start: number, end: number) {
  if (end - start >= WHOLE) return ring(inner, outer);
  // Joined rather than destructured: the bundle targets browsers that need a
  // helper for array destructuring, inlined per module into the page chunk.
  const large = end - start > 180 ? 1 : 0;
  return `M ${point(outer, start).join(" ")} A ${outer} ${outer} 0 ${large} 1 ${point(outer, end).join(" ")} L ${point(inner, end).join(" ")} A ${inner} ${inner} 0 ${large} 0 ${point(inner, start).join(" ")} Z`;
}
