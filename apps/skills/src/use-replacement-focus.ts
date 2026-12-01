import { useEffect, useRef } from "react";

/**
 * Keeps keyboard focus when a button is replaced by the zoom it asked for. A
 * press records whether the button had focus; when `centreKey` then changes,
 * focus moves to the new button for the category just left (whose `value` is
 * that category's key), or else to the first button in the container.
 */
export function useReplacementFocus(centreKey: string) {
  const container = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);
  const previous = useRef(centreKey);

  useEffect(() => {
    const left = (previous.current || centreKey).split("/")[0];
    previous.current = centreKey;
    if (!refocus.current) return;
    refocus.current = false;
    const buttons = container.current?.querySelectorAll("button");
    let target = buttons?.[0];
    buttons?.forEach((button) => {
      if (button.value === left) target = button;
    });
    target?.focus();
  }, [centreKey]);

  /** Call from a button's click: remembers whether it was pressed from the keyboard's focus. */
  function pressed(event: { currentTarget: HTMLButtonElement }) {
    refocus.current = event.currentTarget === document.activeElement;
  }

  return { container, pressed };
}
