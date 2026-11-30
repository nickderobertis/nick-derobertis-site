import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  darkSurfaceTokens,
  designTokens,
  onDarkTokens,
  paletteTokens,
  radiusTokens,
  spacingTokens,
  typeTokens,
} from "./tokens";

const theme = readFileSync(join(import.meta.dirname, "theme.css"), "utf8");

/** Every custom property the theme's `:root` rule declares, by name. */
function declaredTokens(css: string): Record<string, string> {
  const root = /:root\s*\{([^}]*)\}/.exec(css.replace(/\/\*[\s\S]*?\*\//g, ""));
  if (!root?.[1]) throw new Error("theme.css declares no :root rule");
  return Object.fromEntries(
    [...root[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(
      ([, name = "", value = ""]) => [name, value.replace(/\s+/g, " ").trim()],
    ),
  );
}

function luminance(hex: string): number {
  const digits = hex.replace("#", "");
  const full =
    digits.length === 3
      ? [...digits].map((digit) => digit + digit).join("")
      : digits;
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((at) => {
    const channel = Number.parseInt(full.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2's contrast ratio between two opaque colours. */
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

const declared = declaredTokens(theme);
const value = (name: string) => {
  const found = declared[name];
  if (!found) throw new Error(`theme.css declares no ${name}`);
  return found;
};

describe("theme.css", () => {
  it("declares exactly the refreshed tokens", () => {
    expect(Object.keys(declared).sort()).toEqual(
      Object.keys(designTokens).sort(),
    );
  });

  for (const [group, tokens] of Object.entries({
    palette: paletteTokens,
    "type scale": typeTokens,
    spacing: spacingTokens,
    radius: radiusTokens,
    "on-dark": onDarkTokens,
  }))
    it(`holds the refreshed ${group} values`, () => {
      for (const [name, expected] of Object.entries(tokens))
        expect(value(name), name).toBe(expected);
    });

  it("refuses the values the look had before the refresh", () => {
    expect(value("--navy")).not.toBe("#12324a");
    expect(value("--space")).not.toBe("clamp(1rem, 3vw, 2rem)");
  });

  it("measures contrast the way WCAG defines it", () => {
    expect(contrast("#000", "#fff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });

  describe.each(darkSurfaceTokens)("on the dark surface %s", (surface) => {
    it.each([
      "--on-dark-text",
      "--on-dark-heading",
      "--on-dark-link",
      "--on-dark-accent",
    ])("%s holds at least 4.5:1", (token) => {
      expect(contrast(value(token), value(surface))).toBeGreaterThanOrEqual(
        4.5,
      );
    });
    it.each(["--on-dark-mark", "--logo-plate"])(
      "%s holds at least 3:1",
      (token) => {
        expect(contrast(value(token), value(surface))).toBeGreaterThanOrEqual(
          3,
        );
      },
    );
  });

  // The text tokens are legible on every light surface at AA, and the action's
  // surface-coloured label on its coral fill.
  it.each(
    ["--ink", "--navy", "--muted", "--blue"].flatMap((text) =>
      ["--paper", "--surface", "--sky", "--blush", "--warm-grey"].map(
        (surface) => [text, surface],
      ),
    ),
  )("%s on %s holds at least 4.5:1", (text, surface) => {
    expect(contrast(value(text), value(surface))).toBeGreaterThanOrEqual(4.5);
  });

  // A hovered contact link's coral glyph on the tile behind it is a graphic,
  // so it needs 3:1; a hovered page link is white on the bar itself.
  it("a hovered header contact glyph holds at least 3:1 on its tile", () => {
    expect(
      contrast(value("--on-dark-accent"), value("--charcoal-raised")),
    ).toBeGreaterThanOrEqual(3);
  });

  it("an action's label holds at least 4.5:1 on its coral fill", () => {
    expect(
      contrast(value("--surface"), value("--coral-strong")),
    ).toBeGreaterThanOrEqual(4.5);
  });
});
