import { expect, test } from "vitest";
import { type BarGeometry, LABEL_GAP, placeRowLabels } from "./label-placement";

const PADDING = 18;

function bar(
  id: string,
  left: number,
  right: number,
  full: number,
  short = full / 4,
): BarGeometry {
  return { id, left, right, padding: PADDING, widths: { full, short } };
}

test("keeps a title inside a bar wide enough to hold it", () => {
  const { placements, lanes } = placeRowLabels(
    [bar("wide", 100, 400, 200)],
    800,
    false,
  );

  expect(placements.wide).toEqual({ text: "full", side: "inside", lane: 0 });
  expect(lanes).toBe(1);
});

test("counts the bar's padding against the room inside it", () => {
  // 200px of title and 18px of padding is 2px more than the bar has.
  const { placements } = placeRowLabels([bar("snug", 0, 216, 200)], 800, false);

  expect(placements.snug?.side).toBe("right");
});

test("sets a title beside the bar, right before left, when it fits there", () => {
  const { placements } = placeRowLabels(
    [bar("right", 100, 120, 200), bar("left", 700, 720, 200)],
    800,
    false,
  );

  expect(placements.right).toMatchObject({ text: "full", side: "right" });
  // 720 + 6 + 200 runs past the 800px row, so the title goes to the left.
  expect(placements.left).toMatchObject({ text: "full", side: "left" });
});

test("abbreviates only when the full title fits nowhere and the short is allowed", () => {
  const crowded = [bar("crowded", 300, 320, 400, 40)];

  expect(placeRowLabels(crowded, 600, true).placements).toEqual({
    crowded: { text: "short", side: "right", lane: 0 },
  });
  // Without the short title on offer, the bar keeps its own label inside it.
  expect(placeRowLabels(crowded, 600, false).placements).toEqual({
    crowded: { text: "full", side: "inside", lane: 0 },
  });
});

test("tries the short title inside its bar before beside it", () => {
  const { placements } = placeRowLabels(
    [bar("short-inside", 100, 160, 400, 30)],
    300,
    true,
  );

  expect(placements["short-inside"]).toMatchObject({
    text: "short",
    side: "inside",
  });
});

test("opens a lane rather than setting a label over a neighbour", () => {
  const { placements, lanes } = placeRowLabels(
    [
      bar("later", 300, 500, 100),
      // Its title, beside it to the right, would run into the later bar.
      bar("earlier", 200, 250, 120),
      // Clear of both by more than the gap, so it shares the first lane.
      bar("earliest", 0, 100, 50),
    ],
    800,
    false,
  );

  expect(placements.later?.lane).toBe(0);
  expect(placements.earlier).toEqual({ text: "full", side: "right", lane: 1 });
  expect(placements.earliest?.lane).toBe(0);
  expect(lanes).toBe(2);
});

test("keeps the gap between neighbours sharing a lane", () => {
  const touching = placeRowLabels(
    [bar("a", 0, 100, 10), bar("b", 100 + LABEL_GAP - 1, 200, 10)],
    800,
    false,
  );
  const clear = placeRowLabels(
    [bar("a", 0, 100, 10), bar("b", 100 + LABEL_GAP, 200, 10)],
    800,
    false,
  );

  expect(touching.lanes).toBe(2);
  expect(clear.lanes).toBe(1);
});
