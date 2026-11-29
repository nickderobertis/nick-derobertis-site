import type { ResearchCategory } from "@site/data-access-core";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { Icon, isIconClass } from "@site/design-system";
import type { CSSProperties } from "react";
import { categoryMarks } from "./logos";

/**
 * A research category's mark, as the live site drew it: the category's own
 * original SVG where the CV carries one, and its Font Awesome glyph otherwise.
 * The original mark is drawn as a mask over the mark colour, so it takes the
 * same colour as the glyphs beside it on either surface, while the image the
 * page loads stays the remote's own derivative. Both are decoration beside
 * the category's name, so both stay out of the accessibility tree.
 */
export function CategoryIcon({
  category,
}: {
  category: Pick<
    ResearchCategory,
    "id" | "logo_fa_icon_class_str" | "logo_svg_text"
  >;
}) {
  const mark = category.logo_svg_text
    ? categoryMarks[`cv:${category.id}:logo_svg_text`]
    : undefined;
  if (mark)
    return (
      <span
        aria-hidden="true"
        className="category-mark"
        data-mark={category.id}
        style={{ "--mark-image": `url("${mark.src}")` } as CSSProperties}
      />
    );
  const iconClass = category.logo_fa_icon_class_str;
  return iconClass && isIconClass(iconClass) ? (
    <Icon name={iconClass} className="category-glyph" />
  ) : null;
}
