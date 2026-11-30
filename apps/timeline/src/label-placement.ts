/**
 * A role's two labels, in the order a bar tries them: its full title, then its
 * short one. The type is read off this list, so the two cannot drift apart;
 * `as const` keeps each entry its literal so there is a type to read.
 */
export const LABEL_TEXTS = ["full", "short"] as const;
/** Which of a role's two labels a bar shows. */
export type LabelText = (typeof LABEL_TEXTS)[number];
/**
 * Where a bar's label may sit, in the order it is tried: inside the bar, then
 * beside it to its right, then to its left. Literal for the same reason.
 */
export const LABEL_SIDES = ["inside", "right", "left"] as const;
/** Where a bar's label sits. */
export type LabelSide = (typeof LABEL_SIDES)[number];

export interface LabelPlacement {
  text: LabelText;
  side: LabelSide;
  /** The bar's lane within its row, counted from the top. */
  lane: number;
}

/** A bar as laid out on its row, in pixels from the row's left edge. */
export interface BarGeometry {
  id: string;
  left: number;
  right: number;
  /** The bar's horizontal padding, both sides together. */
  padding: number;
  /** How wide each of the role's labels sets, unclipped. */
  widths: Readonly<Record<LabelText, number>>;
}

export interface RowPlacement {
  placements: Record<string, LabelPlacement>;
  lanes: number;
}

/**
 * The space between a bar and a label set beside it, and between neighbours in
 * one lane. timeline.css offsets a label beside its bar by the same 6px, which
 * layout-metrics.spec.ts holds it to.
 */
export const LABEL_GAP = 6;

/** The span a label and its bar take together, or null where it cannot fit. */
function footprint(
  bar: BarGeometry,
  text: LabelText,
  side: LabelSide,
  rowWidth: number,
): readonly [number, number] | null {
  const width = bar.widths[text];
  if (side === "inside")
    return width + bar.padding <= bar.right - bar.left
      ? [bar.left, bar.right]
      : null;
  if (side === "right") {
    const end = bar.right + LABEL_GAP + width;
    return end <= rowWidth ? [bar.left, end] : null;
  }
  const start = bar.left - LABEL_GAP - width;
  return start >= 0 ? [start, bar.right] : null;
}

/**
 * Places every bar's label on one row by a fixed priority: the full title
 * inside its bar when it fits there, otherwise beside the bar — to its right,
 * then its left — when it fits within the row, and only when the full title
 * fits none of those, the short title in the same three places. That happens
 * on a phone, and on a narrow desktop for a long title on a short bar. The
 * first placement that fits is the one taken; the bar then takes the first
 * lane, from the top, where neither it nor its label meets anything already
 * placed, opening a new lane when none is free. A label is therefore never
 * clipped and never set over another bar; only a title no placement can hold
 * falls back to the shortest label inside its bar.
 */
export function placeRowLabels(
  bars: readonly BarGeometry[],
  rowWidth: number,
): RowPlacement {
  // Written with array callbacks rather than for-of loops or destructuring,
  // which this build target would compile to sizeable iterator helpers in the
  // pane's chunk.
  const lanes: Array<Array<readonly [number, number]>> = [];
  const placements: Record<string, LabelPlacement> = {};
  bars.forEach((bar) => {
    let text: LabelText = "short";
    let side: LabelSide = "inside";
    let span: readonly [number, number] = [bar.left, bar.right];
    LABEL_TEXTS.some((candidate) =>
      LABEL_SIDES.some((where) => {
        const fits = footprint(bar, candidate, where, rowWidth);
        if (fits) {
          text = candidate;
          side = where;
          span = fits;
        }
        return fits !== null;
      }),
    );
    let lane = lanes.findIndex((taken) =>
      taken.every(
        (other) =>
          span[1] + LABEL_GAP <= other[0] || span[0] >= other[1] + LABEL_GAP,
      ),
    );
    if (lane === -1) lane = lanes.push([]) - 1;
    lanes[lane]?.push(span);
    placements[bar.id] = { text, side, lane };
  });
  return { placements, lanes: lanes.length };
}
