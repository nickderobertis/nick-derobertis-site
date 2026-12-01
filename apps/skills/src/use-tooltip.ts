import { useRef, useState } from "react";

/**
 * A tooltip's open/close state machine for the button it describes. Pointing
 * at the button or focusing it opens the tooltip, and moving away, blurring or
 * Escape closes it. A touch has no hover, so a tap toggles it instead; the tap
 * focuses the button before its click, so focus from a touch does not open it.
 * Spread `handlers` onto the button.
 */
export function useTooltip() {
  const openState = useState(false);
  const setOpen = openState[1];
  const pointer = useRef("mouse");
  return {
    open: openState[0],
    handlers: {
      onPointerDown(event: { pointerType: string }) {
        pointer.current = event.pointerType;
      },
      onPointerEnter(event: { pointerType: string }) {
        if (event.pointerType !== "touch") setOpen(true);
      },
      onPointerLeave(event: { pointerType: string }) {
        if (event.pointerType !== "touch") setOpen(false);
      },
      onFocus() {
        if (pointer.current !== "touch") setOpen(true);
      },
      onBlur() {
        setOpen(false);
      },
      onClick() {
        // Any press other than a tap opened the tooltip already, by hover or
        // by focus.
        setOpen(pointer.current === "touch" ? !openState[0] : true);
        pointer.current = "mouse";
      },
      onKeyDown(event: { key: string }) {
        if (event.key === "Escape") setOpen(false);
      },
    },
  };
}
