/**
 * WCAG contrast for text drawn over a photograph. axe cannot rate it, because
 * nothing in the DOM says what colour the photograph is beneath any one word,
 * so the photograph is taken at its worst — white beneath light text, black
 * beneath dark text — and every overlay between it and the text is composited
 * over that at its own opacity. An overlay is a solid fill, so its least
 * opaque point is the opacity it is painted at everywhere.
 */

import { z } from "zod";
import {
  black,
  composite,
  contrastRatio,
  parseCssColor,
  requiredContrast,
  white,
} from "./contrast.ts";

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

/** The contrast one run of text holds over the worst the photograph can be. */
export function worstCaseContrast(item: HeroText): {
  ratio: number;
  required: number;
} {
  const text = parseCssColor(item.color);
  // Light text is hardest to read over white, dark text over black.
  const photograph =
    contrastRatio(text, black) >= contrastRatio(text, white) ? white : black;
  const behind = item.overlays
    .map(parseCssColor)
    .reduce((beneath, fill) => composite(fill, beneath), photograph);
  return {
    ratio: contrastRatio(composite(text, behind), behind),
    required: requiredContrast(item.fontSizePx, item.fontWeight),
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
