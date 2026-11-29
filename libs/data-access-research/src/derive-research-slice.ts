import type { Research } from "@site/data-access-core";

/**
 * The research domain as the research page reads it: every field the CV
 * holds, except each category's `logo_svg_text`. The page never renders that
 * SVG text — it draws each category's mark from apps/research's own
 * derivative of it — so carrying it would only add its bytes to every page
 * load.
 */
export function deriveResearchSlice(research: Research): Research {
  return {
    ...research,
    ...(research.categories
      ? {
          categories: research.categories.map(
            ({ logo_svg_text: _omitted, ...category }) => category,
          ),
        }
      : {}),
  };
}
