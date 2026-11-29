/**
 * WCAG 2 contrast arithmetic over the colours a browser computes. axe cannot
 * rate text drawn over an image or a gradient, so the journeys that must say
 * whether such text is legible composite its background themselves and rate
 * the result here.
 */

/** A colour as sRGB channels 0–255 and an alpha 0–1. */
export type Rgba = readonly [
  red: number,
  green: number,
  blue: number,
  alpha: number,
];

export const white: Rgba = [255, 255, 255, 1];
export const black: Rgba = [0, 0, 0, 1];

/**
 * Parses a computed CSS colour: Chrome's `rgb()`/`rgba()` serialisation, or the
 * `color(srgb …)` it gives a `color-mix()` in sRGB.
 */
export function parseCssColor(value: string): Rgba {
  const legacy =
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(
      value.trim(),
    );
  if (legacy) {
    const [, red, green, blue, alpha] = legacy;
    return [Number(red), Number(green), Number(blue), readAlpha(alpha)];
  }
  const srgb =
    /^color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/.exec(
      value.trim(),
    );
  if (srgb) {
    const [, red, green, blue, alpha] = srgb;
    return [
      Number(red) * 255,
      Number(green) * 255,
      Number(blue) * 255,
      readAlpha(alpha),
    ];
  }
  throw new Error(`Not a computed sRGB colour: ${value}`);
}

/** A design token's `#rrggbb` value as an opaque colour. */
export function hexColour(value: string | undefined): Rgba {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value ?? "");
  if (!match) throw new Error(`Not a #rrggbb token value: ${value}`);
  return [
    Number.parseInt(match[1] ?? "", 16),
    Number.parseInt(match[2] ?? "", 16),
    Number.parseInt(match[3] ?? "", 16),
    1,
  ];
}

function readAlpha(alpha: string | undefined): number {
  if (alpha === undefined) return 1;
  return alpha.endsWith("%") ? Number.parseFloat(alpha) / 100 : Number(alpha);
}

/** `top` painted over an opaque `bottom`, by source-over compositing. */
export function composite(top: Rgba, bottom: Rgba): Rgba {
  const alpha = top[3];
  return [
    top[0] * alpha + bottom[0] * (1 - alpha),
    top[1] * alpha + bottom[1] * (1 - alpha),
    top[2] * alpha + bottom[2] * (1 - alpha),
    1,
  ];
}

/**
 * The opaque colour a stack of element backgrounds paints, nearest first: each
 * translucent layer composited over the next until an opaque one is reached,
 * over the page's white canvas beneath them all.
 */
export function compositeBackgrounds(layers: readonly Rgba[]): Rgba {
  const opaqueAt = layers.findIndex((layer) => layer[3] >= 1);
  const painted = opaqueAt === -1 ? layers : layers.slice(0, opaqueAt + 1);
  return painted.reduceRight<Rgba>(
    (beneath, layer) => composite(layer, beneath),
    white,
  );
}

/** WCAG relative luminance of an opaque colour. */
export function relativeLuminance(color: Rgba): number {
  const linear = (channel: number) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * linear(color[0]) +
    0.7152 * linear(color[1]) +
    0.0722 * linear(color[2])
  );
}

/** The WCAG contrast ratio of two opaque colours, from 1 to 21. */
export function contrastRatio(first: Rgba, second: Rgba): number {
  const luminances = [relativeLuminance(first), relativeLuminance(second)];
  return (Math.max(...luminances) + 0.05) / (Math.min(...luminances) + 0.05);
}

/**
 * The AA ratio text owes its background: 3:1 for large text (at least 24px, or
 * at least 18.66px when bold), 4.5:1 for everything else.
 */
export function requiredContrast(
  fontSizePx: number,
  fontWeight: number,
): number {
  const large = fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
  return large ? 3 : 4.5;
}
