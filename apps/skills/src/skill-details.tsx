import type { SkillTreeNode } from "@site/data-access-skills";
import { type RefObject, useLayoutEffect, useRef } from "react";
import { firstUsedText, hoursText } from "./skill-facts";

/** The gap, in CSS pixels, between a segment's edge and its label. */
const GAP = 8;

/**
 * The label for the segment a visitor is pointing at, has focused, or tapped:
 * drawn beside that segment and filled with its colour, as the live chart's
 * hover label is. It is a live region because it is the only thing that
 * changes as the pointer or the focus moves.
 *
 * `anchor` is the point on the segment's edge it sits beside, in the chart's
 * 500-unit square. It is turned into the page's pixels from where the chart is
 * actually drawn, then the label is set to whichever side of that point faces
 * away from the chart's centre, and kept inside the chart's column.
 */
export function SkillDetails({
  skill,
  anchor,
  fill,
  ink,
  chart,
}: {
  skill: SkillTreeNode;
  anchor: readonly number[];
  fill: string;
  ink: string;
  chart: RefObject<SVGSVGElement | null>;
}) {
  const label = useRef<HTMLElement>(null);
  const x = anchor[0] as number;
  const y = anchor[1] as number;

  useLayoutEffect(() => {
    const element = label.current as HTMLElement;
    const svg = chart.current as SVGSVGElement;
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

  return (
    <aside
      ref={label}
      className="skill-details"
      aria-live="polite"
      aria-label="Skill stats"
      style={{ backgroundColor: fill, color: ink }}
    >
      <strong>{skill.title}</strong>
      <span>
        {skill.experience}, level {skill.level} of 5
      </span>
      <span>{hoursText(skill)}</span>
      <span>{firstUsedText(skill)}</span>
    </aside>
  );
}
