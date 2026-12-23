// Demonstration only: reaches /bio so the budget-results job collects a measured route.
import "./bio.css";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { PageShell } from "@site/design-system";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The entry initializes this shared library asynchronously at startup; the page module that reads its content chunk through it is only ever loaded after that.
import { type BioPageProps, settledImport } from "@site/route-state";
import { Suspense, use } from "react";
import { BioHero } from "./bio-hero";
import { BioState } from "./bio-state";
import Skeleton from "./skeleton";
import { useBioView } from "./use-bio-view";

// The biography is its own chunk, requested the moment this page's module is:
// a hover that preloads the route therefore warms it too, and a slow arrival
// shows the skeleton beneath the cover instead of holding the route back.
const content = settledImport(
  import(/* webpackChunkName: "bio-content" */ "./biography"),
);

function Story() {
  const { default: Biography } = use(content);
  return <Biography />;
}

export default function BioPage({ initialView }: BioPageProps) {
  const scenario = useBioView(initialView);
  return (
    // llmlint: ignore[changed_behavior_has_e2e] bio/e2e/bio.spec.ts drives happy, loading, empty, and error states through both host-composed and standalone URLs, and its route journeys hold the biography chunk unresolved through both.
    <PageShell as="article" className="bio-page" aria-labelledby="bio-heading">
      <BioHero />
      {scenario === "loading" ? (
        <Skeleton />
      ) : scenario === "empty" || scenario === "error" ? (
        <BioState state={scenario} />
      ) : (
        <Suspense fallback={<Skeleton />}>
          <Story />
        </Suspense>
      )}
    </PageShell>
  );
}
