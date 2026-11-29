/** WCAG relative luminance of an sRGB colour whose channels run 0–255. */
function luminance(channels: readonly number[]): number {
  const [r = 0, g = 0, b = 0] = channels.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * The fill a period is drawn in under its white label: the CV's own colour for
 * that entry, darkened in steps only as far as it takes for the label to reach
 * WCAG AA (4.5:1). The CV keeps its colours; only how dark one is painted
 * behind text changes, so a pale entry stays its own hue.
 */
export function readableFill(hex: string): string {
  let channels = [1, 3, 5].map((start) =>
    Number.parseInt(hex.slice(start, start + 2), 16),
  );
  while (1.05 / (luminance(channels) + 0.05) < 4.5)
    channels = channels.map((channel) => Math.floor(channel * 0.9));
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}
