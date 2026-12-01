import type { SkillTree, SkillTreeNode } from "@site/data-access-skills";
import { useState } from "react";

/**
 * A category's share of the chart: the skills directly inside it, and at least
 * one, so an empty category is drawn as a sliver rather than as nothing.
 */
function share(category: SkillTreeNode) {
  return Math.max(1, category.children.length);
}

/**
 * The tree's categories in the order the chart draws them: largest share
 * first, as the live site's Plotly sunburst sorts its sectors by value, and in
 * the tree's own order between equals. The order is read from the CV data's
 * tree rather than listed, so it follows the data as it changes.
 */
export function chartCategories(tree: SkillTree) {
  return tree.children
    .slice()
    .sort((left, right) => share(right) - share(left));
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
    (count, category) => count + share(category),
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
