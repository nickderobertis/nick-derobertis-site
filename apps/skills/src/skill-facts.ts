import type { SkillTreeNode } from "@site/data-access-skills";

/**
 * The hours a skill's CV entry estimates, as the live site wrote them. The CV
 * records hours for most skills but not all, so a missing figure is reported
 * as absent rather than as a zero.
 */
export function hoursText(skill: SkillTreeNode) {
  return skill.hours === null
    ? "Hours not recorded"
    : `Est. Hours: ${Math.round(skill.hours).toLocaleString("en-US")}`;
}

/** How long ago the CV says a skill was first used, in whole years. */
export function firstUsedText(skill: SkillTreeNode) {
  if (!skill.firstUsed) return "First use not recorded";
  const years = Math.max(
    0,
    new Date().getUTCFullYear() - Number(skill.firstUsed.slice(0, 4)),
  );
  return `First used: ${years} years ago`;
}
