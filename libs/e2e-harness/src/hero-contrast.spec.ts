import { describe, expect, test } from "vitest";
import {
  contrastRatio,
  heroContrastFailures,
  isLargeText,
  parseColor,
  parseHeroTexts,
  worstCaseContrast,
} from "./hero-contrast.ts";

const night72 = "rgba(10, 25, 38, 0.72)";

describe("reading a computed colour", () => {
  test.each([
    ["rgb(255, 255, 255)", { r: 255, g: 255, b: 255, a: 1 }],
    ["rgba(10, 25, 38, 0.72)", { r: 10, g: 25, b: 38, a: 0.72 }],
    ["color(srgb 0.2 0.4 1 / 0.5)", { r: 51, g: 102, b: 255, a: 0.5 }],
    ["color(srgb 1 1 1)", { r: 255, g: 255, b: 255, a: 1 }],
  ])("reads %s", (value, rgba) => {
    expect(parseColor(value)).toEqual(rgba);
  });

  test("refuses a colour it cannot read rather than guessing", () => {
    expect(() => parseColor("hsl(0 0% 0%)")).toThrow(
      'cannot read the computed colour "hsl(0 0% 0%)"',
    );
  });
});

test("rates black on white at WCAG's 21:1", () => {
  expect(
    contrastRatio(parseColor("rgb(0, 0, 0)"), parseColor("rgb(255, 255, 255)")),
  ).toBeCloseTo(21, 5);
});

test.each([
  [24, 400, true],
  [23.9, 400, false],
  [18.66, 700, true],
  [18.66, 600, false],
])("treats %dpx at weight %d as large: %s", (size, weight, large) => {
  expect(isLargeText(size, weight)).toBe(large);
});

describe("text over a hero", () => {
  test("puts white beneath light text, then composites the scrim over it", () => {
    const { ratio, required } = worstCaseContrast({
      text: "Research Works",
      color: "rgb(255, 255, 255)",
      fontSizePx: 16,
      fontWeight: 400,
      overlays: [night72],
    });
    // 72% of the night token over white is about rgb(79, 89, 99).
    expect(ratio).toBeGreaterThan(6.5);
    expect(ratio).toBeLessThan(7.5);
    expect(required).toBe(4.5);
  });

  test("puts black beneath dark text", () => {
    const { ratio } = worstCaseContrast({
      text: "dark",
      color: "rgb(15, 42, 63)",
      fontSizePx: 16,
      fontWeight: 400,
      overlays: [],
    });
    expect(ratio).toBeLessThan(1.5);
  });

  test("refuses light text with no scrim between it and the photograph", () => {
    expect(
      heroContrastFailures([
        {
          text: "Courses",
          color: "rgb(255, 255, 255)",
          fontSizePx: 60,
          fontWeight: 700,
          overlays: [],
        },
      ]),
    ).toEqual([
      '"Courses" holds 1.00:1 over the worst-case photograph, short of 3:1',
    ]);
  });

  test("admits large text a lighter scrim holds at 3:1 but not body text", () => {
    const lighter = "rgba(10, 25, 38, 0.5)";
    const item = {
      color: "rgb(255, 255, 255)",
      fontWeight: 400,
      overlays: [lighter],
    };
    expect(
      heroContrastFailures([
        { ...item, text: "title", fontSizePx: 48 },
        { ...item, text: "lead", fontSizePx: 16 },
      ]),
    ).toEqual([
      '"lead" holds 3.41:1 over the worst-case photograph, short of 4.5:1',
    ]);
  });

  test("names text over a layer it cannot rate", () => {
    expect(
      heroContrastFailures([
        {
          text: "View on Github",
          color: "rgb(255, 255, 255)",
          fontSizePx: 16,
          fontWeight: 400,
          overlays: [night72],
          unrated: "a gradient overlay",
        },
      ]),
    ).toEqual([
      '"View on Github" sits over a gradient overlay, which cannot be rated',
    ]);
  });
});

describe("what the browser reports about a hero's text", () => {
  test("is read as runs of text with their styles and fills", () => {
    const reported = [
      {
        text: "Courses",
        color: "rgb(255, 255, 255)",
        fontSizePx: 60,
        fontWeight: 700,
        overlays: ["rgba(10, 25, 38, 0.72)"],
      },
    ];
    expect(parseHeroTexts(reported)).toEqual(reported);
  });

  test("is refused when it is not that shape", () => {
    expect(() =>
      parseHeroTexts([{ text: "Courses", color: "white", fontSizePx: "60px" }]),
    ).toThrow();
  });
});
