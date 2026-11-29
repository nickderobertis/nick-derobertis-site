import { describe, expect, test } from "vitest";
import type { Rgba } from "./contrast.ts";
import {
  filledGlyphProblems,
  iconFillProblems,
  iconGlyphProblems,
  iconSizeProblems,
  paintStats,
  type RenderedIcon,
  sameColour,
  solidMarkProblems,
  topicMismatches,
} from "./icons.ts";

const white: Rgba = [255, 255, 255, 1];
const navy: Rgba = [15, 42, 63, 1];

function icon(overrides: Partial<RenderedIcon> = {}): RenderedIcon {
  return {
    where: 'li "Liquidity"',
    glyph: "droplet",
    iconClass: "fas fa-tint",
    role: null,
    width: 32,
    height: 32,
    fill: "rgb(15, 42, 63)",
    opacity: 1,
    background: "rgb(255, 255, 255)",
    ...overrides,
  };
}

/** A width x height RGBA image of `background`, with `paint` at each listed pixel. */
function image(
  width: number,
  height: number,
  background: Rgba,
  painted: (x: number, y: number) => Rgba | undefined,
) {
  const raw = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const colour = painted(x, y) ?? background;
      raw.set([colour[0], colour[1], colour[2], 255], (y * width + x) * 4);
    }
  return raw;
}

const inCircle = (x: number, y: number, radius: number) =>
  (x - 15.5) ** 2 + (y - 15.5) ** 2 <= radius ** 2;

describe("icon glyphs", () => {
  test("admit a mapped glyph and refuse anything else, naming it", () => {
    const mapped = ["droplet", "envelope"];
    expect(iconGlyphProblems([icon()], mapped)).toEqual([]);
    expect(
      iconGlyphProblems(
        [
          icon({ glyph: "triangle-exclamation" }),
          icon({ glyph: "phone", where: "header" }),
          icon({ glyph: "location-dot" }),
          icon({ glyph: "rocket" }),
        ],
        [...mapped, "triangle-exclamation", "phone"],
      ),
    ).toEqual([
      'li "Liquidity": <svg data-icon="triangle-exclamation"> is the warning triangle, which no view may render',
      'header: <svg data-icon="phone"> is a phone or map-marker glyph, for contact details the site no longer shows',
      'li "Liquidity": <svg data-icon="location-dot"> is a phone or map-marker glyph, for contact details the site no longer shows',
      'li "Liquidity": <svg data-icon="rocket"> names a glyph the committed mapping in libs/design-system/src/icon-glyphs.ts does not hold',
    ]);
  });

  test("hold an icon to 32px and a card hero to 80px", () => {
    expect(
      iconSizeProblems([
        icon({ width: 32.3, height: 32 }),
        icon({ role: "card-hero", width: 80, height: 80 }),
      ]),
    ).toEqual([]);
    expect(
      iconSizeProblems([
        icon({ width: 40, height: 32 }),
        icon({ role: "card-hero", width: 96, height: 96 }),
      ]),
    ).toEqual([
      'li "Liquidity": droplet is drawn 40x32 CSS px, over its 32x32 limit',
      'li "Liquidity": droplet is drawn 96x96 CSS px, over its 80x80 limit',
    ]);
  });

  test("refuse a fill that is missing, translucent, faded or too pale", () => {
    expect(iconFillProblems([icon()])).toEqual([]);
    expect(
      iconFillProblems([
        icon({ fill: "none" }),
        icon({ fill: "rgba(15, 42, 63, 0.5)" }),
        icon({ opacity: 0.6 }),
        icon({ fill: "rgb(204, 204, 204)" }),
        icon({ background: "transparent" }),
      ]),
    ).toEqual([
      'li "Liquidity": droplet has no painted fill (none)',
      'li "Liquidity": droplet is not fully opaque (fill rgba(15, 42, 63, 0.5), opacity 1)',
      'li "Liquidity": droplet is not fully opaque (fill rgb(15, 42, 63), opacity 0.6)',
      'li "Liquidity": droplet reads at 1.61:1 against rgb(255, 255, 255), under 3:1',
      'li "Liquidity": droplet sits on no opaque background',
    ]);
  });
});

describe("painted pixels", () => {
  const filled = paintStats(
    image(32, 32, white, (x, y) => (inCircle(x, y, 12) ? navy : undefined)),
    32,
    32,
    4,
    white,
  );
  const outline = paintStats(
    image(32, 32, white, (x, y) =>
      inCircle(x, y, 12) && !inCircle(x, y, 10) ? navy : undefined,
    ),
    32,
    32,
    4,
    white,
  );
  const pale = paintStats(
    image(32, 32, white, (x, y) =>
      inCircle(x, y, 12) ? [204, 204, 204, 1] : undefined,
    ),
    32,
    32,
    4,
    white,
  );

  test("measure a filled glyph's extent and its ink", () => {
    expect(filled.fillRatio).toBeGreaterThan(0.7);
    expect(filled.solidity).toBe(1);
    expect(outline.solidity).toBeLessThan(0.4);
    expect(filled.core).toEqual(navy);
    expect(filledGlyphProblems("liquidity", filled, white)).toEqual([]);
  });

  test("refuse a stroke-only outline and a pale fill", () => {
    expect(filledGlyphProblems("outline", outline, white)).toEqual([
      expect.stringMatching(
        /^outline: paints \d+% of its silhouette, an outline rather than a filled glyph/,
      ),
    ]);
    expect(filledGlyphProblems("pale", pale, white)).toEqual([
      "pale: its painted colour reads at 1.61:1 against the card, under 3:1",
    ]);
    const empty = paintStats(
      image(4, 4, white, () => undefined),
      4,
      4,
      4,
      white,
    );
    expect(empty.painted).toBe(0);
    expect(filledGlyphProblems("blank", empty, white)).toEqual([
      "blank: paints nothing",
    ]);
  });

  test("admit original line art in the opaque mark colour, and refuse it pale or translucent", () => {
    // A diagonal stroke two pixels wide: line art, kept as drawn.
    const line = paintStats(
      image(32, 32, white, (x, y) => (Math.abs(x - y) <= 1 ? navy : undefined)),
      32,
      32,
      4,
      white,
    );
    expect(line.fillRatio).toBeLessThan(0.2);
    expect(solidMarkProblems("options", line, navy, white)).toEqual([]);

    // The same stroke at 40% opacity over white.
    const faded: Rgba = [
      navy[0] * 0.4 + 255 * 0.6,
      navy[1] * 0.4 + 255 * 0.6,
      navy[2] * 0.4 + 255 * 0.6,
      1,
    ];
    const translucent = paintStats(
      image(32, 32, white, (x, y) =>
        Math.abs(x - y) <= 1 ? faded : undefined,
      ),
      32,
      32,
      4,
      white,
    );
    expect(solidMarkProblems("translucent", translucent, navy, white)).toEqual([
      "translucent: its strongest paint is rgb(159, 169, 178), not the opaque mark colour rgb(15, 42, 63) — pale or translucent",
      "translucent: its painted colour reads at 2.39:1 against the card, under 3:1",
    ]);
    expect(solidMarkProblems("pale", pale, navy, white)).toHaveLength(2);
    expect(
      solidMarkProblems(
        "none",
        paintStats(
          image(2, 2, white, () => undefined),
          2,
          2,
          4,
          white,
        ),
        navy,
        white,
      ),
    ).toEqual(["none: paints nothing"]);
  });

  test("tell one mark colour from another", () => {
    expect(sameColour(navy, [20, 45, 60, 1])).toBe(true);
    expect(sameColour(navy, [142, 210, 240, 1])).toBe(false);
  });
});

describe("topic cards", () => {
  const data = [
    {
      title: "Debt Analysis",
      children: [{ title: "Bonds" }, { title: "Yields" }],
    },
    { title: "Debt Portfolio Management" },
  ];

  test("match the data's topics and child topics in order", () => {
    expect(
      topicMismatches(
        "Debt",
        [
          { title: "Debt Analysis", children: ["Bonds", "Yields"] },
          { title: "Debt Portfolio Management", children: [] },
        ],
        data,
      ),
    ).toEqual([]);
  });

  test("refuse a reordered or missing child topic, and a missing card", () => {
    expect(
      topicMismatches(
        "Debt",
        [
          { title: "Debt Analysis", children: ["Yields", "Bonds"] },
          { title: "Debt Portfolio Management", children: [] },
        ],
        data,
      ),
    ).toEqual([
      'Debt: the "Debt Analysis" card lists ["Yields","Bonds"], not the data\'s ["Bonds","Yields"]',
    ]);
    expect(
      topicMismatches(
        "Debt",
        [
          { title: "Debt Analysis", children: ["Bonds"] },
          { title: "Debt Portfolio Management", children: [] },
        ],
        data,
      ),
    ).toHaveLength(1);
    expect(
      topicMismatches(
        "Debt",
        [{ title: "Debt Analysis", children: ["Bonds", "Yields"] }],
        data,
      ),
    ).toEqual([
      'Debt: renders the topic cards ["Debt Analysis"], not the data\'s ["Debt Analysis","Debt Portfolio Management"]',
    ]);
  });
});
