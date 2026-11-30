import type { SkillTree, SkillTreeNode } from "@site/data-access-skills";
import { useId, useState } from "react";
import { firstUsedText, hoursText } from "./skill-facts";

/** The top of the self-evaluated scale every level bar is drawn against. */
const MAX_LEVEL = 5;

/**
 * What every row shows under its name: the level bar, and the hours line the
 * live site wrote beneath it. The bar is drawn for a sighted visitor; the
 * level it draws is also written out for a screen reader.
 */
function RowContent({ skill }: { skill: SkillTreeNode }) {
  return (
    <>
      <span className="skill-row-head">
        <span className="skill-row-name">{skill.title}</span>
        <span className="visually-hidden">
          Level {skill.level} of {MAX_LEVEL}.
        </span>
        <span className="skill-level-bar" aria-hidden="true">
          <span style={{ width: `${(skill.level / MAX_LEVEL) * 100}%` }} />
        </span>
      </span>
      <span className="skill-row-facts">
        {hoursText(skill)}, {firstUsedText(skill)}
      </span>
    </>
  );
}

/**
 * One row of the tree. A skill with children is a disclosure button that opens
 * them as rows beneath it, and each row keeps its own open state, so any number
 * of branches can be open at once. Children are only rendered once opened: the
 * full tree is over a thousand rows, most of which no visitor will open.
 */
function SkillRow({ skill }: { skill: SkillTreeNode }) {
  // Read by index rather than destructured: the bundle targets browsers that
  // need a helper for array destructuring, inlined per module.
  const openState = useState(false);
  const open = openState[0];
  const groupId = useId();
  if (skill.children.length === 0)
    return (
      <li className="skill-node">
        <div className="skill-row">
          <RowContent skill={skill} />
        </div>
      </li>
    );
  return (
    <li className="skill-node">
      <button
        type="button"
        className="skill-row"
        aria-expanded={open}
        aria-controls={open ? groupId : undefined}
        onClick={() => openState[1](!open)}
      >
        <RowContent skill={skill} />
      </button>
      {open ? (
        <SkillRows
          id={groupId}
          label={`${skill.title} skills`}
          skills={skill.children}
        />
      ) : null}
    </li>
  );
}

function SkillRows({
  id,
  label,
  skills,
}: {
  id?: string;
  label?: string;
  skills: readonly SkillTreeNode[];
}) {
  return (
    // An explicit list role, because Safari drops a list's semantics once its
    // markers are styled away, and the nesting is what this view conveys.
    // biome-ignore lint/a11y/noRedundantRoles: see above.
    <ul className="skill-tree" id={id} aria-label={label} role="list">
      {skills.map((skill) => (
        <SkillRow key={skill.id} skill={skill} />
      ))}
    </ul>
  );
}

/**
 * The chart's alternative: the live site's dropdown view, as a disclosure tree.
 * Every category is a row that opens its skills in place beneath it, and every
 * group inside opens the same way, so a visitor reads the whole hierarchy —
 * with each skill's level bar and hours — without a pointer or an SVG.
 */
export function Dropdowns({ tree }: { tree: SkillTree }) {
  return (
    <section className="skills-dropdowns" aria-label="Skills dropdown browser">
      <SkillRows label="Skills by category" skills={tree.children} />
    </section>
  );
}
