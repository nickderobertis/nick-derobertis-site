// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { Icon } from "@site/design-system";
import { useId, useRef, useState } from "react";

/**
 * The live site's info marker, with its styled tooltip in place of the
 * browser's own. The marker is a button, so a keyboard reaches it and a touch
 * can tap it: pointing at it or focusing it opens the tooltip, a tap toggles
 * it, and Escape or moving away closes it. The tooltip describes the button
 * whether or not it is showing, so a screen reader hears the note either way.
 */
export function SkillsInfo({ paragraphs }: { paragraphs: readonly string[] }) {
  const openState = useState(false);
  const setOpen = openState[1];
  const pointer = useRef("mouse");
  const tipId = useId();
  return (
    <div className="skills-info">
      <button
        type="button"
        aria-label="About this view"
        aria-describedby={tipId}
        onPointerDown={(event) => {
          pointer.current = event.pointerType;
        }}
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") setOpen(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "touch") setOpen(false);
        }}
        onFocus={() => {
          // A tap focuses the button before its click toggles the tooltip.
          if (pointer.current !== "touch") setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onClick={() => {
          // A tap has no hover to open the tooltip, so it toggles it; any
          // other press opened it already, by hover or by focus.
          setOpen(pointer.current === "touch" ? !openState[0] : true);
          pointer.current = "mouse";
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
      >
        <Icon name="fas fa-info-circle" />
      </button>
      <div
        role="tooltip"
        id={tipId}
        className="skills-tooltip"
        hidden={!openState[0]}
      >
        {paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
    </div>
  );
}
