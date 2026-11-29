/**
 * WCAG contrast for text drawn over a photograph. axe cannot rate it, because
 * nothing in the DOM says what colour the photograph is beneath any one word,
 * so the photograph is taken at its worst — white beneath light text, black
 * beneath dark text — and every overlay between it and the text is composited
 * over that at its own opacity. An overlay is a solid fill, so its least
 * opaque point is the opacity it is painted at everywhere.
 */

import { z } from "zod";

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

/**
 * One run of text over a hero, as the browser computed its styles: its colour,
 * size and weight, the fills between the photograph and it (outermost first),
 * and any layer the composite cannot rate, such as a gradient overlay.
 */
const heroTextSchema = z.strictObject({
  text: z.string().min(1),
  color: z.string(),
  fontSizePx: z.number().positive(),
  fontWeight: z.number().int().positive(),
  overlays: z.array(z.string()),
  unrated: z.string().optional(),
});
export type HeroText = z.infer<typeof heroTextSchema>;

/** Reads what the browser reported about a hero's text, refusing any other shape. */
export function parseHeroTexts(reported: unknown): HeroText[] {
  return z.array(heroTextSchema).parse(reported);
}

/**
 * Reads a computed CSS colour: `rgb()`/`rgba()` with comma-separated channels,
 * or the `color(srgb …)` form relative colour syntax computes to.
 */
export function parseColor(value: string): Rgba {
  const legacy =
    /^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/.exec(
      value,
    );
  if (legacy)
    return {
      r: Number(legacy[1]),
      g: Number(legacy[2]),
      b: Number(legacy[3]),
      a: legacy[4] === undefined ? 1 : Number(legacy[4]),
    };
  const srgb =
    /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)$/.exec(
      value,
    );
  if (srgb)
    return {
      r: Number(srgb[1]) * 255,
      g: Number(srgb[2]) * 255,
      b: Number(srgb[3]) * 255,
      a: srgb[4] === undefined ? 1 : Number(srgb[4]),
    };
  throw new Error(`cannot read the computed colour ${JSON.stringify(value)}`);
}

/** WCAG relative luminance of an opaque colour. */
export function luminance({ r, g, b }: Rgba): number {
  const linear = (channel: number) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** A fill painted at its own opacity over an opaque colour beneath it. */
export function over(top: Rgba, beneath: Rgba): Rgba {
  const mix = (a: number, b: number) => top.a * a + (1 - top.a) * b;
  return {
    r: mix(top.r, beneath.r),
    g: mix(top.g, beneath.g),
    b: mix(top.b, beneath.b),
    a: 1,
  };
}

export function contrastRatio(a: Rgba, b: Rgba): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

const white: Rgba = { r: 255, g: 255, b: 255, a: 1 };
const black: Rgba = { r: 0, g: 0, b: 0, a: 1 };

/** WCAG's large text: 24px, or 18.66px (14pt) when bold. */
export function isLargeText(fontSizePx: number, fontWeight: number) {
  return fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
}

/** The contrast one run of text holds over the worst the photograph can be. */
export function worstCaseContrast(item: HeroText): {
  ratio: number;
  required: number;
} {
  const text = parseColor(item.color);
  // Light text is hardest to read over white, dark text over black.
  const photograph =
    contrastRatio(text, black) >= contrastRatio(text, white) ? white : black;
  const behind = item.overlays
    .map(parseColor)
    .reduce((beneath, fill) => over(fill, beneath), photograph);
  return {
    ratio: contrastRatio(over(text, behind), behind),
    required: isLargeText(item.fontSizePx, item.fontWeight) ? 3 : 4.5,
  };
}

/** Every run of text that falls short of AA over the worst-case photograph. */
export function heroContrastFailures(items: readonly HeroText[]): string[] {
  return items.flatMap((item) => {
    if (item.unrated)
      return [
        `"${item.text}" sits over ${item.unrated}, which cannot be rated`,
      ];
    const { ratio, required } = worstCaseContrast(item);
    return ratio >= required
      ? []
      : [
          `"${item.text}" holds ${ratio.toFixed(2)}:1 over the worst-case photograph, short of ${required}:1`,
        ];
  });
}
