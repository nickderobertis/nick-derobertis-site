import { expect, test } from "vitest";
import {
  black,
  composite,
  compositeBackgrounds,
  contrastRatio,
  hexColour,
  parseCssColor,
  relativeLuminance,
  requiredContrast,
  white,
} from "./contrast.ts";

test("reads every serialisation Chrome computes a colour to", () => {
  expect(parseCssColor("rgb(15, 42, 63)")).toEqual([15, 42, 63, 1]);
  expect(parseCssColor("rgba(255, 255, 255, 0.08)")).toEqual([
    255, 255, 255, 0.08,
  ]);
  expect(parseCssColor("rgb(10 25 38 / 68%)")).toEqual([10, 25, 38, 0.68]);
  const mixed = parseCssColor("color(srgb 0.0392157 0.0980392 0.14902 / 0.68)");
  expect(mixed[0]).toBeCloseTo(10, 0);
  expect(mixed[3]).toBe(0.68);
  expect(parseCssColor("color(srgb 1 1 1)")).toEqual([255, 255, 255, 1]);
});

test("refuses a colour it cannot rate", () => {
  expect(() => parseCssColor("transparent")).toThrow(
    "Not a computed sRGB colour: transparent",
  );
});

test("composites a translucent layer over an opaque one", () => {
  expect(composite([0, 0, 0, 0.5], white)).toEqual([127.5, 127.5, 127.5, 1]);
  expect(composite([10, 20, 30, 1], white)).toEqual([10, 20, 30, 1]);
});

test("composites translucent backgrounds down to an opaque colour", () => {
  expect(compositeBackgrounds([])).toEqual(white);
  expect(compositeBackgrounds([[0, 0, 0, 0.5]])).toEqual([
    127.5, 127.5, 127.5, 1,
  ]);
  expect(
    compositeBackgrounds([
      [0, 0, 0, 0.5],
      [10, 20, 30, 1],
      [255, 0, 0, 1],
    ]),
  ).toEqual([5, 10, 15, 1]);
});

test("rates contrast the way WCAG does, in either order", () => {
  expect(relativeLuminance(white)).toBeCloseTo(1);
  expect(relativeLuminance(black)).toBe(0);
  expect(contrastRatio(white, black)).toBeCloseTo(21);
  expect(contrastRatio(black, white)).toBeCloseTo(21);
  // The palette's navy under white text.
  expect(contrastRatio(white, [15, 42, 63, 1])).toBeCloseTo(14.75, 1);
});

test("owes large text 3:1 and everything else 4.5:1", () => {
  expect(requiredContrast(16, 400)).toBe(4.5);
  expect(requiredContrast(18.66, 400)).toBe(4.5);
  expect(requiredContrast(18.66, 700)).toBe(3);
  expect(requiredContrast(24, 400)).toBe(3);
});

test("reads a design token's hex value as an opaque colour, and refuses anything else", () => {
  expect(hexColour("#0f2a3f")).toEqual([15, 42, 63, 1]);
  expect(() => hexColour("navy")).toThrow("Not a #rrggbb token value: navy");
  expect(() => hexColour(undefined)).toThrow("Not a #rrggbb token value");
});
