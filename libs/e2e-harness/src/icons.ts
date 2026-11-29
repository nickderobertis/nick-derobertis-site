/**
 * The checks every icon journey applies to what a browser rendered: which
 * glyph each inline icon names, how large it is drawn, whether it is painted
 * in one opaque colour that reads against its surface, and — from the pixels a
 * screenshot of it holds — whether a Font Awesome glyph is filled rather than
 * outlined and whether an original mark is one solid, fully opaque colour.
 *
 * These are pure so they are proved here over fixtures, and the journeys feed
 * them what `icon-browser.ts` collects from a real page.
 */
import { contrastRatio, parseCssColor, type Rgba } from "./contrast.ts";

/** One `svg[data-icon]` as a page rendered it. */
export interface RenderedIcon {
  /** Where it sits, for a failure message: its nearest labelled ancestor. */
  where: string;
  /** The glyph its `data-icon` names. */
  glyph: string;
  /** The class it was drawn for, from its `data-icon-class`. */
  iconClass: string;
  /** `card-hero` for Home's feature-card icons. */
  role: string | null;
  width: number;
  height: number;
  /** The computed `fill` of the glyph's path. */
  fill: string;
  /** The product of every `opacity` from the icon up to the document. */
  opacity: number;
  /** The opaque colour behind it: its nearest painted ancestors, composited. */
  background: string;
}

/** The glyph no view may render: the warning triangle. */
export const warningTriangle = "triangle-exclamation";
/** The glyphs of the contact details the site no longer shows. */
export const refusedContactGlyphs = ["phone", "location-dot"] as const;

/**
 * Each rendered icon whose glyph is outside the committed mapping, or is the
 * warning triangle or a refused contact glyph, as a sentence naming it.
 */
export function iconGlyphProblems(
  icons: readonly RenderedIcon[],
  mapped: readonly string[],
): string[] {
  const allowed = new Set(mapped);
  return icons.flatMap((icon) => {
    const at = `${icon.where}: <svg data-icon="${icon.glyph}">`;
    if (icon.glyph === warningTriangle)
      return [`${at} is the warning triangle, which no view may render`];
    if ((refusedContactGlyphs as readonly string[]).includes(icon.glyph))
      return [
        `${at} is a phone or map-marker glyph, for contact details the site no longer shows`,
      ];
    if (!allowed.has(icon.glyph))
      return [
        `${at} names a glyph the committed mapping in libs/design-system/src/icon-glyphs.ts does not hold`,
      ];
    return [];
  });
}

/** The largest box an icon may take: 80px for a card hero, 32px otherwise. */
export function iconSizeLimit(icon: Pick<RenderedIcon, "role">): number {
  return icon.role === "card-hero" ? 80 : 32;
}

/** Each icon drawn larger than its limit, as a sentence naming it. */
export function iconSizeProblems(icons: readonly RenderedIcon[]): string[] {
  return icons.flatMap((icon) => {
    const limit = iconSizeLimit(icon);
    // Sub-pixel layout rounds a 32px box to 32.0000x; a pixel is the tolerance.
    return icon.width > limit + 0.5 || icon.height > limit + 0.5
      ? [
          `${icon.where}: ${icon.glyph} is drawn ${Math.round(icon.width)}x${Math.round(icon.height)} CSS px, over its ${limit}x${limit} limit`,
        ]
      : [];
  });
}

function opaque(colour: string): Rgba | undefined {
  try {
    return parseCssColor(colour);
  } catch {
    return undefined;
  }
}

/**
 * Each icon whose computed fill is not one opaque colour, or whose fill reads
 * at under 3:1 against the opaque colour behind it.
 */
export function iconFillProblems(icons: readonly RenderedIcon[]): string[] {
  return icons.flatMap((icon) => {
    const at = `${icon.where}: ${icon.glyph}`;
    const fill = opaque(icon.fill);
    if (!fill) return [`${at} has no painted fill (${icon.fill})`];
    if (fill[3] < 1 || icon.opacity < 1)
      return [
        `${at} is not fully opaque (fill ${icon.fill}, opacity ${icon.opacity})`,
      ];
    const background = opaque(icon.background);
    if (!background) return [`${at} sits on no opaque background`];
    const ratio = contrastRatio(fill, background);
    return ratio < 3
      ? [
          `${at} reads at ${ratio.toFixed(2)}:1 against ${icon.background}, under 3:1`,
        ]
      : [];
  });
}

/** What a screenshot of one icon's box shows once its background is removed. */
export interface PaintStats {
  /** Pixels that differ from the background at all. */
  painted: number;
  /** The area of the smallest box holding every painted pixel. */
  boundsArea: number;
  /** `painted / boundsArea`: how much of its own extent the mark covers. */
  fillRatio: number;
  /**
   * `painted / (painted + enclosed)`: how much of its own silhouette the mark
   * paints, where `enclosed` is every unpainted pixel the background cannot
   * reach from the box's edge. An outline encloses a large unpainted interior;
   * a filled glyph paints nearly all of its silhouette.
   */
  solidity: number;
  /** The colour of its most strongly painted pixels: the ink itself, not its anti-aliased edge. */
  core: Rgba;
}

/** How far a pixel is from the background, in the largest channel difference. */
function distance(pixel: Rgba, background: Rgba): number {
  return Math.max(
    Math.abs(pixel[0] - background[0]),
    Math.abs(pixel[1] - background[1]),
    Math.abs(pixel[2] - background[2]),
  );
}

/**
 * Reads raw pixels (`channels` bytes each, row-major) against the colour
 * behind them. A pixel more than `threshold` from the background in any
 * channel is painted; the core colour averages the painted pixels at least
 * 90% as far from the background as the farthest one, so it is the ink rather
 * than its anti-aliased edge.
 */
export function paintStats(
  raw: Uint8Array,
  width: number,
  height: number,
  channels: number,
  background: Rgba,
  threshold = 24,
): PaintStats {
  const pixels: { x: number; y: number; colour: Rgba; far: number }[] = [];
  const paintedAt = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * channels;
      const colour: Rgba = [
        raw[at] ?? 0,
        raw[at + 1] ?? 0,
        raw[at + 2] ?? 0,
        1,
      ];
      const far = distance(colour, background);
      if (far > threshold) {
        pixels.push({ x, y, colour, far });
        paintedAt[y * width + x] = 1;
      }
    }
  if (pixels.length === 0)
    return {
      painted: 0,
      boundsArea: 0,
      fillRatio: 0,
      solidity: 0,
      core: background,
    };
  const xs = pixels.map(({ x }) => x);
  const ys = pixels.map(({ y }) => y);
  const boundsArea =
    (Math.max(...xs) - Math.min(...xs) + 1) *
    (Math.max(...ys) - Math.min(...ys) + 1);
  const farthest = Math.max(...pixels.map(({ far }) => far));
  const core = pixels.filter(({ far }) => far >= farthest * 0.9);
  const mean = (channel: 0 | 1 | 2) =>
    core.reduce((sum, { colour }) => sum + colour[channel], 0) / core.length;
  const enclosed =
    width * height - pixels.length - outside(paintedAt, width, height);
  return {
    painted: pixels.length,
    boundsArea,
    fillRatio: pixels.length / boundsArea,
    solidity: pixels.length / (pixels.length + enclosed),
    core: [mean(0), mean(1), mean(2), 1],
  };
}

/** How many unpainted pixels the box's edge reaches, four-connected. */
function outside(paintedAt: Uint8Array, width: number, height: number) {
  const reached = new Uint8Array(width * height);
  const queue: number[] = [];
  const visit = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const at = y * width + x;
    if (paintedAt[at] || reached[at]) return;
    reached[at] = 1;
    queue.push(at);
  };
  for (let x = 0; x < width; x++) {
    visit(x, 0);
    visit(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    visit(0, y);
    visit(width - 1, y);
  }
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    const x = next % width;
    const y = (next - x) / width;
    visit(x + 1, y);
    visit(x - 1, y);
    visit(x, y + 1);
    visit(x, y - 1);
  }
  return reached.reduce((sum, value) => sum + value, 0);
}

/**
 * The share of its own silhouette a Font Awesome glyph must paint to be the
 * solid style rather than an outline. Calibrated against real renders at
 * twice the pixels: the least solid glyph the research cards draw
 * (earth-americas) paints 74.5% of its silhouette on either card, while a
 * stroke-only outline circle in Font Awesome's regular weight (a 48-unit ring
 * on its 512 grid) paints 39.7%. The research journey attaches its measured
 * table on every run.
 */
export const minimumGlyphSolidity = 0.6;

/** Whether a Font Awesome glyph paints a filled shape and reads against its surface. */
export function filledGlyphProblems(
  where: string,
  stats: PaintStats,
  background: Rgba,
): string[] {
  const problems: string[] = [];
  if (stats.painted === 0) return [`${where}: paints nothing`];
  if (stats.solidity < minimumGlyphSolidity)
    problems.push(
      `${where}: paints ${(stats.solidity * 100).toFixed(0)}% of its silhouette, an outline rather than a filled glyph (at least ${minimumGlyphSolidity * 100}%)`,
    );
  return [...problems, ...contrastProblems(where, stats, background)];
}

function contrastProblems(where: string, stats: PaintStats, background: Rgba) {
  const ratio = contrastRatio(stats.core, background);
  return ratio < 3
    ? [
        `${where}: its painted colour reads at ${ratio.toFixed(2)}:1 against the card, under 3:1`,
      ]
    : [];
}

/** How far, per channel, a painted core may sit from the colour it should be. */
const colourTolerance = 12;

/**
 * Whether an original mark — line art included, whose geometry is kept as
 * recovered — is painted in one solid, fully opaque colour: its strongest
 * pixels are the surface's mark colour itself, not a paler or translucent
 * version of it, and that colour reads at 3:1 against the card.
 */
export function solidMarkProblems(
  where: string,
  stats: PaintStats,
  markColour: Rgba,
  background: Rgba,
): string[] {
  if (stats.painted === 0) return [`${where}: paints nothing`];
  const off = distance(stats.core, markColour);
  return [
    ...(off > colourTolerance
      ? [
          `${where}: its strongest paint is rgb(${stats.core
            .slice(0, 3)
            .map(Math.round)
            .join(", ")}), not the opaque mark colour rgb(${markColour
            .slice(0, 3)
            .map(Math.round)
            .join(", ")}) — pale or translucent`,
        ]
      : []),
    ...contrastProblems(where, stats, background),
  ];
}

/** Whether two painted cores are the same colour, within the tolerance. */
export function sameColour(first: Rgba, second: Rgba): boolean {
  return distance(first, second) <= colourTolerance;
}

/** One topic card as a page rendered it: its heading and its numbered children. */
export interface RenderedTopic {
  title: string;
  children: readonly string[];
}

/** One topic as the CV data holds it. */
export interface ExpectedTopic {
  title: string;
  children?: readonly { title: string }[];
}

/**
 * Each way a course's rendered topic cards differ from its data: a card
 * missing, extra or out of order, or a child topic missing, extra or out of
 * order under its card.
 */
export function topicMismatches(
  course: string,
  rendered: readonly RenderedTopic[],
  expected: readonly ExpectedTopic[],
): string[] {
  const titles = (topics: readonly { title: string }[]) =>
    topics.map(({ title }) => title);
  const want = titles(expected);
  const got = titles(rendered);
  if (JSON.stringify(want) !== JSON.stringify(got))
    return [
      `${course}: renders the topic cards ${JSON.stringify(got)}, not the data's ${JSON.stringify(want)}`,
    ];
  return expected.flatMap((topic, index) => {
    const wantChildren = titles(topic.children ?? []);
    const gotChildren = rendered[index]?.children ?? [];
    return JSON.stringify(wantChildren) === JSON.stringify(gotChildren)
      ? []
      : [
          `${course}: the "${topic.title}" card lists ${JSON.stringify(gotChildren)}, not the data's ${JSON.stringify(wantChildren)}`,
        ];
  });
}
