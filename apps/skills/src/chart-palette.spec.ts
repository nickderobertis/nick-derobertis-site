import { expect, test } from "vitest";
import { live, liveChartCategoryAccessibleLabels } from "../e2e/live-snapshot";
import { CATEGORY_PAINT } from "./chart-palette";

function channels(hex: string) {
  return [1, 3, 5].map((index) =>
    Number.parseInt(hex.slice(index, index + 2), 16),
  );
}

/** A colour's red, green and blue channels, 0 to 255. */
function rgb(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

/** `hex` mixed with white, `amount` of the way. */
function tint(hex: string, amount: number) {
  return `#${channels(hex)
    .map((value) =>
      Math.round(value + (255 - value) * amount)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** WCAG 2 contrast ratio between two `#rrggbb` colours. */
function contrast(first: string, second: string) {
  const luminance = (hex: string) => {
    const linear = (value: number) => {
      const unit = value / 255;
      return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
    };
    const [r, g, b] = rgb(hex);
    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  };
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Whichever of black and white contrasts more with `fill`. */
function bestInk(fill: string) {
  return contrast(fill, "#000000") >= contrast(fill, "#ffffff")
    ? "#000000"
    : "#ffffff";
}

test("checks its own arithmetic against WCAG's fixed points", () => {
  expect(tint("#000000", 1)).toBe("#ffffff");
  expect(tint("#204060", 0.5)).toBe("#90a0b0");
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
});

test("paints the categories in the live sunburst's colours, in the order it draws them", () => {
  expect(CATEGORY_PAINT.map((paint) => paint.fill)).toEqual(
    live.chart.categoryFills.map((entry) => entry.fill),
  );
  // The colours are listed in the order the live chart draws its categories,
  // which is the order this chart draws them in too.
  expect(live.chart.categoryFills.map((entry) => entry.category)).toEqual(
    liveChartCategoryAccessibleLabels.map((label) =>
      label.replace(/ category, \d+ skills$/, ""),
    ),
  );
});

test("tints each category's skills as the live chart's skill opacity shows them over white", () => {
  for (const paint of CATEGORY_PAINT)
    expect(paint.tint, paint.fill).toBe(
      tint(paint.fill, 1 - live.chart.leafOpacity),
    );
});

test("writes on every segment colour and skill tint in the ink that contrasts more, at AA", () => {
  for (const paint of CATEGORY_PAINT)
    for (const [fill, ink] of [
      [paint.fill, paint.ink],
      [paint.tint, paint.tintInk],
    ] satisfies [string, string][]) {
      expect(ink, fill).toBe(bestInk(fill));
      expect(contrast(fill, ink), fill).toBeGreaterThanOrEqual(4.5);
    }
});
