// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { Icon } from "@site/design-system";
import { useId } from "react";
import { useTooltip } from "./use-tooltip";

/**
 * The live site's info marker, with its styled tooltip in place of the
 * browser's own. The marker is a button, so a keyboard reaches it and a touch
 * can tap it: pointing at it or focusing it opens the tooltip, a tap toggles
 * it, and Escape or moving away closes it. The tooltip describes the button
 * whether or not it is showing, so a screen reader hears the note either way.
 */
export function SkillsInfo({ paragraphs }: { paragraphs: readonly string[] }) {
  const tooltip = useTooltip();
  const tipId = useId();
  return (
    <div className="skills-info">
      <button
        type="button"
        aria-label="About this view"
        aria-describedby={tipId}
        onPointerDown={tooltip.handlers.onPointerDown}
        onPointerEnter={tooltip.handlers.onPointerEnter}
        onPointerLeave={tooltip.handlers.onPointerLeave}
        onFocus={tooltip.handlers.onFocus}
        onBlur={tooltip.handlers.onBlur}
        onClick={tooltip.handlers.onClick}
        onKeyDown={tooltip.handlers.onKeyDown}
      >
        <Icon name="fas fa-info-circle" />
      </button>
      <div
        role="tooltip"
        id={tipId}
        className="skills-tooltip"
        hidden={!tooltip.open}
      >
        {paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
    </div>
  );
}
