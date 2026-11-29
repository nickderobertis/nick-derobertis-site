import type { SoftwareProject } from "@site/data-access-core";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { PageShell } from "@site/design-system";
import type { SoftwarePageProps } from "@site/route-state";
import { Suspense, use } from "react";
import "./software.css";
import Skeleton from "./skeleton";
import { SoftwareHero } from "./software-hero";
import { SoftwareState } from "./software-state";
import { useSoftwarePage } from "./use-software-page";

// The grid and the CV data it renders are their own chunk, requested the moment
// this page's module is: a hover that preloads the route therefore warms them
// too, and a slow arrival shows the skeleton beneath the banner instead of
// holding the whole route back.
const content = import(
  /* webpackChunkName: "software-content" */ "./software-content"
);
let loaded: Awaited<typeof content> | undefined;
void content.then((module) => {
  loaded = module;
});

function Projects({ projects }: { projects?: readonly SoftwareProject[] }) {
  const { default: SoftwareContent } = loaded ?? use(content);
  return <SoftwareContent projects={projects} />;
}

export default function SoftwarePage({
  initialView,
  projects,
}: SoftwarePageProps<SoftwareProject[]>) {
  const view = useSoftwarePage(initialView);
  return (
    // llmlint: ignore[changed_behavior_has_e2e] software/e2e/software.spec.ts drives this page's happy, empty, loading, and error scenarios through both standalone and host-composed URLs, and its route journeys hold the projects chunk unresolved through both.
    <PageShell
      as="article"
      className="software-page"
      aria-labelledby="software-heading"
    >
      <SoftwareHero />
      {view === "loading" ? (
        <Skeleton />
      ) : view === "error" || view === "empty" ? (
        <SoftwareState state={view} />
      ) : (
        <Suspense fallback={<Skeleton />}>
          <Projects projects={projects} />
        </Suspense>
      )}
    </PageShell>
  );
}
