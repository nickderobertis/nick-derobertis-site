import { expect, test } from "vitest";
import { CATEGORY_COLORS, contrast, textOn, tint } from "./chart-palette";

test("mixes a colour with white by the amount asked", () => {
  expect(tint("#000000", 0)).toBe("#000000");
  expect(tint("#000000", 1)).toBe("#ffffff");
  expect(tint("#204060", 0.5)).toBe("#90a0b0");
});

test("measures contrast as WCAG does", () => {
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
  expect(contrast("#ffffff", "#ffffff")).toBe(1);
});

test("writes on every segment colour, and every skill tint, in an ink that holds AA contrast", () => {
  for (const color of CATEGORY_COLORS)
    for (const fill of [color, tint(color, 0.3)])
      expect(contrast(fill, textOn(fill)), fill).toBeGreaterThanOrEqual(4.5);
  expect(textOn("#ffffff")).toBe("#000000");
  expect(textOn("#000000")).toBe("#ffffff");
});
