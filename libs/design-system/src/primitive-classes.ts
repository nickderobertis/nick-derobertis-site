export type PrimitiveName =
  | "PageShell"
  | "SectionHeading"
  | "SectionTitle"
  | "Card"
  | "ActionLink"
  | "Skeleton"
  | "PaneState";

/**
 * The class each primitive publishes on the element it renders, and that
 * `primitives.css` styles. The primitives read their class from here and so
 * does every check that finds them on a rendered page, so renaming one renames
 * it for both, and a stylesheet left behind fails the token audit rather than
 * the audit skipping the primitive.
 */
export const primitiveClasses: Readonly<Record<PrimitiveName, string>> = {
  PageShell: "pane",
  SectionHeading: "section-heading",
  SectionTitle: "section-title",
  Card: "card",
  ActionLink: "action",
  Skeleton: "remote-skeleton",
  PaneState: "pane-state",
};
