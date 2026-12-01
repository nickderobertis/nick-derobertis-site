import type { SkillTreeNode } from "@site/data-access-skills";
import type { RefObject } from "react";
import { firstUsedText, hoursText } from "./skill-facts";
import { usePositionBeside } from "./use-position-beside";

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
  anchor: readonly [number, number];
  fill: string;
  ink: string;
  chart: RefObject<SVGSVGElement | null>;
}) {
  const label = usePositionBeside(anchor, chart);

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
