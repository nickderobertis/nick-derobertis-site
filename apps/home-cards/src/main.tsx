// eslint-disable-next-line @nx/enforce-module-boundaries -- CSS must remain an initial asset while the shared design-system JavaScript initializes asynchronously.
import "@site/design-system/styles.css";
import { lazy, Suspense } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "./cards.css";

// Non-eager shares require an async import boundary before scope initialization.
// llmlint: ignore[changed_behavior_has_e2e] This Home Cards entry delays shared design-system resolution until its federation scope is ready. apps/shell/e2e/shared-scope.spec.ts verifies host-composed and standalone container startup, while apps/shell/e2e/site.spec.ts includes Cards in the JavaScript-disabled standalone journey covering every Home pane; its empty, loading, and data-error states did not change.
const [{ default: Skeleton }] = await Promise.all([
  import("./skeleton"),
  import("@site/design-system"),
]);

// Named as the container's own `./Page` expose chunk, so this document and a
// host composing the pane load one chunk of page code rather than a copy each.
const pageModule = import(
  /* webpackChunkName: "__federation_expose_Page" */ "./page"
);
const Page = lazy(() => pageModule);

const root = document.getElementById("root");
if (!root) throw new Error("Missing remote root");
const canHydrate = root.hasChildNodes() && !window.location.search;
if (canHydrate) {
  const { default: HydratedPage } = await pageModule;
  hydrateRoot(root, <HydratedPage />);
} else {
  root.replaceChildren();
  createRoot(root).render(
    <Suspense fallback={<Skeleton />}>
      <Page />
    </Suspense>,
  );
}
