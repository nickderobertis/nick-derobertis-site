import { type RefObject, useLayoutEffect, useRef } from "react";

/** The gap, in CSS pixels, between a segment's edge and its label. */
const GAP = 8;

/**
 * Places an absolutely positioned label beside `anchor`, a point in the
 * chart's 500-unit square: turned into the page's pixels from where the chart
 * is actually drawn, set on whichever side of that point faces away from the
 * chart's centre, and kept inside the label's containing block. Runs after
 * every render, since the label's size changes with what it says.
 */
export function usePositionBeside(
  anchor: readonly [number, number],
  chart: RefObject<SVGSVGElement | null>,
) {
  const label = useRef<HTMLElement>(null);
  const x = anchor[0];
  const y = anchor[1];

  useLayoutEffect(() => {
    // Layout effects run once both elements are mounted: the label is this
    // component's own, and the chart is drawn before any label is shown.
    const element = label.current as HTMLElement;
    const svg = chart.current as SVGSVGElement;
    // An element in the document always has a parent to be positioned in.
    const frame = (element.offsetParent ?? element.parentElement) as Element;
    const drawn = svg.getBoundingClientRect();
    const box = frame.getBoundingClientRect();
    const scale = drawn.width / 500;
    const pointX = drawn.left - box.left + x * scale;
    const pointY = drawn.top - box.top + y * scale;
    const width = element.offsetWidth;
    const wanted = x >= 250 ? pointX + GAP : pointX - GAP - width;
    const left = Math.max(0, Math.min(wanted, box.width - width));
    element.style.left = `${left}px`;
    element.style.top = `${pointY - element.offsetHeight / 2}px`;
  });

  return label;
}
