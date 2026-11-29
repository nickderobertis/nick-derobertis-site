import type { RouteView } from "@site/route-state";
import { useEffect, useState } from "react";

/**
 * The view the route shows. `loading` is the preview a visitor or a capture
 * steers the route into; it demonstrates the skeleton and then hands the
 * projects back, rather than sticking for the rest of the session.
 */
export function useSoftwarePage(initialView?: RouteView): RouteView {
  const [view, setView] = useState<RouteView>(initialView ?? "default");
  useEffect(() => {
    if (view !== "loading") return;
    const timer = window.setTimeout(() => setView("default"), 1_500);
    return () => window.clearTimeout(timer);
  }, [view]);
  return view;
}
