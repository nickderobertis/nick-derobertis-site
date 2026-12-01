import type { Skill, Skills } from "@site/data-access-core";

/**
 * The seven categories the skills views open on, in the order the live site's
 * dropdown view lists them. The CV records each skill's parents but not which
 * of them a visitor should start from, so this is the one choice made here.
 */
const CATEGORY_IDS: readonly string[] = [
  "programming",
  "data-science",
  "frameworks",
  "dev-ops",
  "presentation",
  "other",
  "iot",
];

export interface SkillTreeNode {
  readonly children: readonly SkillTreeNode[];
  readonly experience: string;
  readonly firstUsed: string | null;
  readonly hours: number | null;
  readonly id: string;
  readonly level: number;
  readonly title: string;
}

export interface SkillTree {
  readonly children: readonly SkillTreeNode[];
  /**
   * How many distinct skills the categories lead to: every skill shown
   * beneath a category, counted once however many groups list it, and not
   * the categories themselves unless one is also a group inside another.
   */
  readonly skillCount: number;
  readonly title: "Skills";
}

function experienceLabel(level: number) {
  return ["Novice", "Familiar", "Proficient", "Advanced", "High Aptitude"][
    Math.max(0, Math.min(4, level - 1))
  ] as string;
}

/**
 * Capitalises the first letter of every word, a hyphen starting a word too.
 * The class is ASCII, because a Unicode property escape is compiled into a
 * table several kilobytes long for the browsers the bundle targets, and every
 * name the CV carries is written in ASCII.
 */
function capitaliseWords(text: string) {
  return text.replace(
    /(^|[\s-])([a-z])/g,
    (_, start: string, letter: string) => start + letter.toUpperCase(),
  );
}

/**
 * A skill's name as the CV asks for it to be shown. `standard` names are
 * written in title case ("data munging" is shown as "Data Munging"),
 * `preserve` names are shown as written ("pandas", "gRPC/protobuf"), and
 * `preserve_first_word` keeps the first word as written and title-cases the
 * rest ("Bloomberg terminal" is shown as "Bloomberg Terminal").
 */
export function displayName(skill: Skill): string {
  const style = skill.display_case ?? "standard";
  if (style === "preserve") return skill.name;
  if (style === "preserve_first_word") {
    // Index arithmetic rather than destructuring: the bundle targets browsers
    // that need a helper for array destructuring, and it is inlined per module.
    const space = skill.name.indexOf(" ");
    return space < 0
      ? skill.name
      : skill.name.slice(0, space) + capitaliseWords(skill.name.slice(space));
  }
  return capitaliseWords(skill.name);
}

/**
 * Builds the skill tree the skills views browse. A skill's `related_skill_ids`
 * are its parents, so each listed skill appears under every parent it names —
 * Frameworks is a category of its own and also a group inside Programming —
 * and its children are, recursively, the listed skills that name it. Siblings
 * run from the highest level down, keeping the CV's order between equals.
 *
 * Each skill's subtree is the same wherever it appears, so it is built once and
 * shared. A skill that is its own ancestor would make the tree infinite, so
 * that refuses the whole domain rather than rendering a truncated tree.
 *
 * It iterates with array methods rather than `for…of` or spreads, because the
 * bundle targets browsers that need a helper for each of those, inlined into
 * the page chunk this runs in, which is held to a byte budget.
 */
export function buildSkillTree(skills: Skills): SkillTree {
  const listed = skills.filter((skill) => skill.listed !== false);
  if (listed.length === 0)
    return { children: [], skillCount: 0, title: "Skills" };
  const childrenOf = new Map<string, Skill[]>();
  listed.forEach((skill) => {
    const parents = skill.related_skill_ids ?? [];
    parents.forEach((parentId, index) => {
      if (parents.indexOf(parentId) !== index) return;
      const siblings = childrenOf.get(parentId) ?? [];
      siblings.push(skill);
      childrenOf.set(parentId, siblings);
    });
  });
  const built = new Map<string, SkillTreeNode>();
  const building = new Set<string>();
  function toNode(skill: Skill): SkillTreeNode {
    const done = built.get(skill.id);
    if (done) return done;
    if (building.has(skill.id))
      throw new Error(`Skills data nests ${skill.id} inside itself`);
    building.add(skill.id);
    const children = (childrenOf.get(skill.id) ?? [])
      .slice()
      .sort((left, right) => right.level - left.level)
      .map(toNode);
    building.delete(skill.id);
    const starts =
      skill.experience?.periods?.map((period) => period.start) ?? [];
    const node: SkillTreeNode = {
      children,
      experience: experienceLabel(skill.level),
      firstUsed: starts.sort()[0] ?? null,
      hours: skill.experience?.total_hours ?? null,
      id: skill.id,
      level: skill.level,
      title: displayName(skill),
    };
    built.set(skill.id, node);
    return node;
  }
  const categories = CATEGORY_IDS.map((categoryId) => {
    const category = skills.find((skill) => skill.id === categoryId);
    if (!category)
      throw new Error(`Skills data is missing category ${categoryId}`);
    return toNode(category);
  });
  const shown = new Set<string>();
  function countBeneath(node: SkillTreeNode) {
    node.children.forEach((child) => {
      if (shown.has(child.id)) return;
      shown.add(child.id);
      countBeneath(child);
    });
  }
  categories.forEach(countBeneath);
  return { children: categories, skillCount: shown.size, title: "Skills" };
}
