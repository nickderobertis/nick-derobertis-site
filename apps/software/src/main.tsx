// eslint-disable-next-line @nx/enforce-module-boundaries -- CSS must remain an initial asset while the shared design-system JavaScript initializes asynchronously.
import "@site/design-system/styles.css";
import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";

// Non-eager shares require an async import boundary before scope initialization.
// llmlint: ignore[changed_behavior_has_e2e] This Software entry waits for container initialization before resolving shared design-system and route-state modules. Its composed and standalone browser proof is in apps/shell/e2e/shared-scope.spec.ts, with the JavaScript-disabled standalone pane journey for every Home pane in apps/shell/e2e/site.spec.ts; software empty, loading, and data-error states are unchanged.
const [{ default: Skeleton }] = await Promise.all([
  import("./skeleton"),
  import("@site/design-system"),
]);
const { parseRouteView, routeViewQueryKeys } = await import(
  "@site/route-state"
);

// Named as the container's own `./Page` expose chunk, so this document and a
// host composing the route load one chunk of page code rather than a copy each.
const Page = lazy(
  () => import(/* webpackChunkName: "__federation_expose_Page" */ "./page"),
);

const root = document.getElementById("root");
if (!root) throw new Error("Missing remote root");
// The standalone boundary has no router, so this entry is where the view
// override is read; the shell's route validates the same parameter through
// validateSearch and hands the result to the same prop.
const initialView = parseRouteView(
  new URLSearchParams(window.location.search).get(routeViewQueryKeys.software),
);
createRoot(root).render(
  <Suspense fallback={<Skeleton />}>
    <Page initialView={initialView} />
  </Suspense>,
);
