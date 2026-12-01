import type { SkillTree, SkillTreeNode } from "@site/data-access-skills";
import { useState } from "react";

/**
 * The order the live site's sunburst draws its categories in, clockwise from
 * its first. The dropdown view lists them in a different order of its own, so
 * the chart puts the tree's categories into this one, and a category this list
 * does not name follows the ones it does.
 */
const CHART_ORDER: readonly string[] = [
  "frameworks",
  "programming",
  "dev-ops",
  "data-science",
  "other",
  "presentation",
  "iot",
];

function chartRank(category: SkillTreeNode) {
  const rank = CHART_ORDER.indexOf(category.id);
  return rank === -1 ? CHART_ORDER.length : rank;
}

/** The tree's categories in the order the chart draws them. */
export function chartCategories(tree: SkillTree) {
  return tree.children
    .slice()
    .sort((left, right) => chartRank(left) - chartRank(right));
}

/**
 * The sunburst's drill-down. `active` is the category a visitor zoomed into, so
 * the chart draws that one category's skills instead of all seven; `focused` is
 * whichever sector or control the pointer or the focus ring is on. Sizing every
 * category by at least one child keeps an empty category visible rather than
 * collapsing it to a zero-width sliver.
 */
export function useChartModel(tree: SkillTree) {
  const [active, setActive] = useState<SkillTreeNode | null>(null);
  const [focused, setFocused] = useState<SkillTreeNode | null>(null);
  const orderedCategories = chartCategories(tree);
  const categories = active ? [active] : orderedCategories;
  const total = categories.reduce(
    (count, category) => count + Math.max(1, category.children.length),
    0,
  );
  return {
    active,
    orderedCategories,
    categories,
    focused,
    setActive,
    setFocused,
    total,
  };
}
