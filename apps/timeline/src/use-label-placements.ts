import { type RefObject, useLayoutEffect, useState } from "react";
import {
  type BarGeometry,
  type LabelPlacement,
  type LabelText,
  placeRowLabels,
} from "./label-placement";

export interface LabelLayout {
  placements: Readonly<Record<string, LabelPlacement>>;
  /** Each row's lane count, by the organisation the row names. */
  lanes: Readonly<Record<string, number>>;
}

const EMPTY: LabelLayout = { placements: {}, lanes: {} };

/** A pixel length the browser computed, or nothing where it computed none. */
function pixels(value: string): number {
  return Number.parseFloat(value) || 0;
}

/**
 * Reads every row's bars and both of each bar's labels off the laid-out chart.
 * Both labels are always laid out, the one not shown unseen, so each can be
 * measured whichever is showing.
 */
function measure(rows: HTMLElement): LabelLayout {
  const layout: {
    placements: Record<string, LabelPlacement>;
    lanes: Record<string, number>;
  } = {
    placements: {},
    lanes: {},
  };
  // Array.from rather than spreading or iterating the node lists, which this
  // build target would compile to sizeable iterator helpers in the pane's chunk.
  Array.from(rows.querySelectorAll<HTMLElement>("[data-row]")).forEach(
    (row) => {
      // A row or bar that names nothing is not one timeline-row.tsx and
      // timeline-period.tsx render, so it is left out rather than keyed by
      // nothing.
      const name = row.dataset.row;
      if (!name) return;
      const origin = row.getBoundingClientRect();
      const bars: BarGeometry[] = [];
      Array.from(row.querySelectorAll<HTMLElement>("[data-entry]")).forEach(
        (bar) => {
          const id = bar.dataset.entry;
          if (!id) return;
          const box = bar.getBoundingClientRect();
          const style = getComputedStyle(bar);
          // A label the bar does not write fits nowhere.
          const width = (text: LabelText) =>
            bar.querySelector(`[data-label="${text}"]`)?.getBoundingClientRect()
              .width ?? Number.POSITIVE_INFINITY;
          bars.push({
            id,
            left: box.left - origin.left,
            right: box.right - origin.left,
            padding: pixels(style.paddingLeft) + pixels(style.paddingRight),
            widths: { full: width("full"), short: width("short") },
          });
        },
      );
      const placed = placeRowLabels(bars, origin.width);
      Object.assign(layout.placements, placed.placements);
      layout.lanes[name] = placed.lanes;
    },
  );
  return layout;
}

/**
 * Where each bar's label goes, re-read whenever the chart's width changes, its
 * fonts finish loading, or a filter changes which rows it shows. Until it is
 * first read — on the server, and without JavaScript — the stylesheet's own
 * layout stands, so the prerendered chart is unchanged by hydrating it.
 */
export function useLabelPlacements(
  rows: RefObject<HTMLElement | null>,
  shown: string,
): LabelLayout {
  // Indexed rather than destructured, for the same reason as above.
  const state = useState<LabelLayout>(EMPTY);
  const setLayout = state[1];
  useLayoutEffect(() => {
    const element = rows.current;
    if (!element) return;
    let live = true;
    const place = () => {
      if (!live) return;
      const next = measure(element);
      setLayout((previous) =>
        JSON.stringify(previous) === JSON.stringify(next) ? previous : next,
      );
    };
    // The key names what the rows show, so a filter change re-places them.
    void shown;
    place();
    // A browser without these still places every label once, as it loads.
    const observer =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(place)
        : undefined;
    observer?.observe(element);
    void document.fonts?.ready.then(place);
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, [rows, shown]);
  return state[0];
}
