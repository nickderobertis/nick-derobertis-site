import { expect, test } from "vitest";
import { ENTRY_COLORS } from "./entry-colors";
import { readableFill } from "./readable-fill";

function contrastWithWhite(hex: string) {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

test("keeps a colour white text already reads on", () => {
  expect(readableFill("#28344a")).toBe("#28344a");
});

test("darkens a pale colour until a white label reaches AA", () => {
  expect(contrastWithWhite("#ffb7e3")).toBeLessThan(4.5);
  const fill = readableFill("#ffb7e3");
  expect(contrastWithWhite(fill)).toBeGreaterThanOrEqual(4.5);
  // Still the entry's own hue: red stays its strongest channel.
  expect(Number.parseInt(fill.slice(1, 3), 16)).toBeGreaterThan(
    Number.parseInt(fill.slice(3, 5), 16),
  );
});

test("gives every CV entry a fill its white label reads on", () => {
  for (const color of Object.values(ENTRY_COLORS))
    expect(contrastWithWhite(readableFill(color))).toBeGreaterThanOrEqual(4.5);
});
