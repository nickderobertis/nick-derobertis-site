import type { RoutePath } from "@site/e2e-harness";

/**
 * The query that puts each route's data boundary into its error state, and the
 * copy a visitor then reads: Home's panes share one `state` query, and each
 * route remote owns its own.
 */
// llmlint: ignore[code_lands_in_the_domain_that_owns_it] The shell owns host composition, and these rows are the host's view of each route it composes: the query a visitor's URL carries into the composed route and the copy the host-composed page then shows, which only the shell's journeys read.
export const routeErrorViews: Readonly<
  Record<RoutePath, { query: string; text: string }>
> = {
  "": { query: "state=error", text: "Featured stories could not be loaded." },
  bio: { query: "bio-view=error", text: "Biography unavailable" },
  research: {
    query: "research-scenario=error",
    text: "Research is unavailable",
  },
  software: {
    query: "software-view=error",
    text: "Software projects are unavailable",
  },
  courses: { query: "courses-view=error", text: "Courses are unavailable" },
};
