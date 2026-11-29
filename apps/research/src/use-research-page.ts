import type { Research } from "@site/data-access-core";
import type { AsyncViewState } from "@site/route-state";
import { useEffect, useState } from "react";

/**
 * What the route shows. A `ready` view without a value renders the committed
 * slice, which the projects' own chunk carries; a host's resolved research
 * travels as its value.
 */
export type ResearchView =
  | { name: "loading" }
  | { name: "error" }
  | { name: "ready"; value?: Research };

/**
 * `loading` is the preview a visitor or a capture steers the route into; it
 * demonstrates the skeleton and then hands the projects back, rather than
 * sticking for the rest of the session.
 */
export function useResearchPage(
  initialState?: AsyncViewState<Research>,
): ResearchView {
  const [state, setState] = useState<ResearchView>(
    () => initialState ?? { name: "ready" },
  );
  useEffect(() => {
    if (state.name !== "loading") return;
    const timer = window.setTimeout(() => setState({ name: "ready" }), 1_500);
    return () => window.clearTimeout(timer);
  }, [state.name]);
  return state;
}
