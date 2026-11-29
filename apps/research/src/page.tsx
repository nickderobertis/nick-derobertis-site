import type { Research } from "@site/data-access-core";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { PageShell } from "@site/design-system";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The entry initializes this shared library asynchronously at startup; the page module that reads its content chunk through it is only ever loaded after that.
import { type ResearchPageProps, settledImport } from "@site/route-state";
import { Suspense, use } from "react";
import { ResearchHero } from "./research-hero";
import { ResearchState } from "./research-state";
import Skeleton from "./skeleton";
import { useResearchPage } from "./use-research-page";
import "./research.css";

// The projects and the CV data they render are their own chunk, requested the
// moment this page's module is: a hover that preloads the route therefore
// warms them too, and a slow arrival shows the skeleton beneath the banner
// instead of holding the whole route back.
const content = settledImport(
  import(/* webpackChunkName: "research-content" */ "./research-content"),
);

function Projects({ research }: { research?: Research }) {
  const { default: ResearchContent } = use(content);
  return <ResearchContent research={research} />;
}

export default function ResearchPage({
  initialState,
}: ResearchPageProps<Research>) {
  const state = useResearchPage(initialState);
  return (
    // llmlint: ignore[changed_behavior_has_e2e] research/e2e/research.spec.ts drives this page's happy, empty, loading, and error scenarios through both standalone and host-composed URLs, and its route journeys hold the projects chunk unresolved through both.
    <PageShell
      as="article"
      className="research-page"
      aria-labelledby="research-heading"
    >
      <ResearchHero />
      {state.name === "loading" ? (
        <Skeleton />
      ) : state.name === "error" ? (
        <ResearchState state="error" />
      ) : (
        <Suspense fallback={<Skeleton />}>
          <Projects research={state.value} />
        </Suspense>
      )}
    </PageShell>
  );
}
