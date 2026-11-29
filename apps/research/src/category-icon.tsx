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
  category: Pick<ResearchCategory, "id" | "logo_fa_icon_class_str">;
}) {
  // The research slice a standalone page reads drops the SVG text itself, so
  // whether a category has an original mark is whether its derivative is
  // declared; logos.spec.ts and the image provenance spec hold that map to the
  // vendored data.
  const mark = categoryMarks[`cv:${category.id}:logo_svg_text`];
  if (mark)
    return (
      <span
        aria-hidden="true"
        className="category-mark"
        data-mark={category.id}
        // React types `style` without custom properties; this one is the
        // only knob the mask reads, so the object is widened to name it.
        style={{ "--mark-image": `url("${mark.src}")` } as CSSProperties}
      />
    );
  const iconClass = category.logo_fa_icon_class_str;
  return iconClass && isIconClass(iconClass) ? (
    <Icon name={iconClass} className="category-glyph" />
  ) : null;
}
