import { createElement, type JSX } from "react";
import { classNames } from "./class-names";
import { type IconClass, iconGlyph } from "./icon-glyphs";

export interface IconProps {
  /** A class the glyph table maps; any other string is a type error. */
  name: IconClass;
  /**
   * What the icon says when nothing beside it does, for an icon that stands
   * alone. Without one the icon is decoration and stays out of the
   * accessibility tree.
   */
  label?: string;
  /**
   * Home's feature-card hero: drawn up to 80x80 CSS px instead of the 32x32
   * every other icon is held to.
   */
  hero?: boolean;
  className?: string;
}

/**
 * One Font Awesome glyph, drawn as an inline `<svg>` filled with the colour
 * of the text around it (`--icon-color` overrides that on a surface whose
 * marks take their own token). It renders nothing for a class the table does
 * not map, so no stand-in glyph can ever reach a page.
 */
export function Icon({
  name,
  label,
  hero = false,
  className,
}: IconProps): JSX.Element | null {
  const entry = iconGlyph(name);
  if (!entry) return null;
  const [width, height, , , path] = entry.glyph.icon;
  const paths = typeof path === "string" ? [path] : path;
  // createElement, as every primitive here is written: JSX would pull the
  // automatic runtime into the design system's share.
  return createElement(
    "svg",
    {
      className: classNames("site-icon", className),
      viewBox: `0 0 ${width} ${height}`,
      xmlns: "http://www.w3.org/2000/svg",
      fill: "currentColor",
      focusable: "false",
      "data-icon": entry.glyph.iconName,
      "data-icon-class": name,
      "data-icon-role": hero ? "card-hero" : undefined,
      ...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true }),
    },
    ...paths.map((d) => createElement("path", { key: d, d })),
  );
}
