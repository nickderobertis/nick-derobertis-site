/**
 * The live sunburst's category colours, in the order the chart draws its
 * categories. A category's skills are drawn in a lighter tint of its colour,
 * mixed here rather than by lowering opacity, so the colour a segment shows is
 * the colour its hover label is filled with, whatever it is drawn over.
 */
export const CATEGORY_COLORS: readonly string[] = [
  "#267bb5",
  "#ff7f0e",
  "#2ca02c",
  "#d62728",
  "#9467bd",
  "#8c564b",
  "#df65b0",
];

const DARK_TEXT = "#000000";
const LIGHT_TEXT = "#ffffff";

function channels(hex: string) {
  return [1, 3, 5].map((index) =>
    Number.parseInt(hex.slice(index, index + 2), 16),
  );
}

function toHex(values: readonly number[]) {
  return `#${values.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
}

/** `hex` mixed with white, `amount` of the way: the tint a skill segment is drawn in. */
export function tint(hex: string, amount: number) {
  return toHex(channels(hex).map((value) => value + (255 - value) * amount));
}

/** WCAG 2 relative luminance of a `#rrggbb` colour. */
function luminance(hex: string) {
  const linear = channels(hex).map((value) => {
    const unit = value / 255;
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  });
  return (
    0.2126 * (linear[0] as number) +
    0.7152 * (linear[1] as number) +
    0.0722 * (linear[2] as number)
  );
}

/** WCAG 2 contrast ratio between two `#rrggbb` colours. */
export function contrast(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * The text colour written on a segment, or on the label filled with its
 * colour: whichever of near-black and white contrasts more with it.
 */
export function textOn(fill: string) {
  return contrast(fill, DARK_TEXT) >= contrast(fill, LIGHT_TEXT)
    ? DARK_TEXT
    : LIGHT_TEXT;
}
