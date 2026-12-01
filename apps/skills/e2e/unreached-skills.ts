import { displayName, skills } from "@site/data-access-skills";
import { liveCategories } from "./live-snapshot";

/**
 * The display names of the listed skills in the CV the site consumes that no
 * path from a category reaches through `related_skill_ids`, read from that
 * data rather than restated: the skills views are built from those parent
 * links alone, so a skill none of them leads to is shown in neither view. They
 * are the twelve soft skills the CV files under its unlisted soft-skills
 * record, none of which the live site showed.
 */
export function unreachedSkillNames(): string[] {
  const listed = skills.filter((skill) => skill.listed !== false);
  // A category is a root whether or not its own record is listed: the CV
  // files Other as unlisted, yet the views open on it all the same.
  const reached = new Set(
    skills
      .filter((skill) => liveCategories.includes(displayName(skill)))
      .map((skill) => skill.id),
  );
  for (let grew = true; grew; ) {
    grew = false;
    for (const skill of listed)
      if (
        !reached.has(skill.id) &&
        (skill.related_skill_ids ?? []).some((parent) => reached.has(parent))
      ) {
        reached.add(skill.id);
        grew = true;
      }
  }
  return listed
    .filter((skill) => !reached.has(skill.id))
    .map((skill) => displayName(skill));
}
