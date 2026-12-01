import type { SkillTreeNode } from "@site/data-access-skills";
import { useEffect, useRef } from "react";

/**
 * The chart's category buttons. At the top level each category gets a button
 * that zooms the chart into it; zoomed in, one button zooms back out a level.
 * Pointing at or focusing a button shows the facts of the segment it names,
 * beside that segment. A button pressed from the keyboard is replaced by the
 * zoom it asked for, so focus moves to the button that replaces it.
 */
export function ChartControls({
  centre,
  centreKey,
  categories,
  onExplore,
  onZoomOut,
  onSpotlight,
}: {
  centre: SkillTreeNode | null;
  /** The key of the segment `centre` is drawn as. */
  centreKey: string;
  categories: readonly SkillTreeNode[];
  onExplore: (category: SkillTreeNode) => void;
  onZoomOut: () => void;
  onSpotlight: (key: string | null) => void;
}) {
  const controls = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);
  const previous = useRef(centreKey);
  const clear = () => onSpotlight(null);

  useEffect(() => {
    const left = (previous.current || centreKey).split("/")[0];
    previous.current = centreKey;
    if (!refocus.current) return;
    refocus.current = false;
    const buttons = controls.current?.querySelectorAll("button");
    let target = buttons?.[0];
    buttons?.forEach((button) => {
      if (button.value === left) target = button;
    });
    target?.focus();
  }, [centreKey]);

  function pressed(event: { currentTarget: HTMLButtonElement }) {
    refocus.current = event.currentTarget === document.activeElement;
  }

  return (
    <div className="chart-keyboard-controls" ref={controls}>
      {centre ? (
        <button
          type="button"
          onClick={(event) => {
            pressed(event);
            onZoomOut();
          }}
          onFocus={() => onSpotlight(centreKey)}
          onBlur={clear}
          onPointerEnter={() => onSpotlight(centreKey)}
          onPointerLeave={clear}
        >
          {`Zoom out from ${centre.title}`}
        </button>
      ) : (
        categories.map((category) => (
          <button
            type="button"
            key={category.id}
            value={category.id}
            onClick={(event) => {
              pressed(event);
              onExplore(category);
            }}
            onFocus={() => onSpotlight(category.id)}
            onBlur={clear}
            onPointerEnter={() => onSpotlight(category.id)}
            onPointerLeave={clear}
          >
            {`Explore ${category.title} category`}
          </button>
        ))
      )}
    </div>
  );
}
