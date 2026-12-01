import type { SkillTreeNode } from "@site/data-access-skills";
import { firstUsedText, hoursText } from "./skill-facts";

/**
 * What the pane says about the skill a visitor is pointing at or has focused.
 * It is a live region because it is the only thing that changes as the pointer
 * or the focus ring moves.
 */
export function SkillDetails({ skill }: { skill: SkillTreeNode }) {
  return (
    <aside
      className="skill-details"
      aria-live="polite"
      aria-label="Skill stats"
    >
      <strong>{skill.title}</strong>
      <span>{skill.experience}</span>
      <span>{hoursText(skill)}</span>
      <span>{firstUsedText(skill)}</span>
    </aside>
  );
}
