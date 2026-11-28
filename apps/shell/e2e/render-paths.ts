import {
  homePanes,
  type RemoteContract,
  type RoutePath,
  remoteContract,
  siteRoutes,
} from "@site/e2e-harness";

/**
 * The query that puts each route's data boundary into its error state, and the
 * copy a visitor then reads: Home's panes share one `state` query, and each
 * route remote owns its own.
 */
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

/**
 * Every remote's own published document under `remotes/<name>/`, which the
 * Pages artifact deploys beside the composed routes: Home, the four route
 * remotes, and Home's seven panes.
 */
export function standaloneRemotes(): RemoteContract[] {
  return [
    remoteContract("home"),
    ...siteRoutes().flatMap(({ path }) => (path ? [remoteContract(path)] : [])),
    ...homePanes(),
  ];
}
