import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { parseSiteRoutes } from "@site/route-state";
import { z } from "zod";
import { childEnvironment, nxVariables } from "./child-environment.mjs";

// llmlint: ignore-file[changed_behavior_has_e2e] This Node CLI has no browser interface: it prints the routes the Lighthouse budgets measure for a push range. lighthouse-routes.spec.ts drives it as a real subprocess over the real Nx project graph and real commits.

/**
 * Which of the shell's routes a change reaches, read from Nx.
 *
 * What a visitor loads on a route is what three builds produce: its owning
 * remote's, the builds of the child remotes that remote composes (Home's seven
 * panes), and the host's, which bundles the layout every route renders
 * through. So a route is selected exactly when Nx reports one of those `build`
 * tasks affected for the range.
 *
 * Affectedness is asked of Nx per task (`nx show projects --affected
 * --with-target build` with NX_LEGACY_AFFECTED=false), not per project. The
 * workspace keeps `affected.legacy` for its other selections, and under it the
 * host is a project Nx reports affected for nearly any change, because its
 * `lint` target owns the workspace-wide `eslint .` whose inputs are every
 * TypeScript file. A task is affected only through its own inputs, so the
 * host's `build` is reported for what it is built from — its sources, the
 * libraries it bundles, `tsconfig.base.json` and the other shared inputs Nx
 * resolves for it — and not for an edit to one remote or to its own tests.
 */

const workspace = path.resolve(import.meta.dirname, "../..");
const projectName = z.string().regex(/^[a-z][a-z0-9-]*$/);
const dependsOnEntry = z.union([
  z.string(),
  z
    .object({ target: z.string(), projects: z.array(z.string()).optional() })
    .passthrough(),
]);
const graphSchema = z.object({
  graph: z.object({
    nodes: z.record(
      projectName,
      z.object({
        data: z
          .object({
            root: z.string().min(1),
            targets: z
              .record(
                z.string(),
                z
                  .object({ dependsOn: z.array(dependsOnEntry).optional() })
                  .passthrough(),
              )
              .optional(),
          })
          .passthrough(),
      }),
    ),
  }),
});
const affectedSchema = z.array(projectName);
/** What Nx and git run under: the variables they read, never the whole caller's. */
function toolEnvironment(set = {}) {
  return childEnvironment({ optional: nxVariables, set });
}

const revision = z
  .string()
  .min(1)
  .refine((value) => !value.startsWith("-"), {
    message: "must name a commit, not an option",
  });

/** The project graph as `nx graph --file` writes it. */
export function readProjectGraph(cwd = workspace) {
  const directory = mkdtempSync(path.join(tmpdir(), "lighthouse-graph-"));
  try {
    const file = path.join(directory, "graph.json");
    execFileSync("bun", ["x", "nx", "graph", `--file=${file}`], {
      cwd,
      env: toolEnvironment(),
      stdio: ["ignore", "ignore", "pipe"],
    });
    return graphSchema.parse(JSON.parse(readFileSync(file, "utf8"))).graph;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** The shell's routes, from its own route contract. */
export function siteRoutes(cwd = workspace) {
  return parseSiteRoutes(
    JSON.parse(
      readFileSync(path.join(cwd, "apps/shell/src/routes.json"), "utf8"),
    ),
  );
}

/** The project composing the served site: the one declaring `prerender`. */
function hostProject(graph) {
  const hosts = Object.entries(graph.nodes)
    .filter(([, node]) => node.data.targets?.prerender)
    .map(([name]) => name);
  if (hosts.length !== 1)
    throw new Error(
      `expected exactly one project declaring prerender to compose the site, found ${JSON.stringify(hosts)}`,
    );
  return hosts[0];
}

/** The remotes a project's build composes, as the federation plugin derived them. */
function composedRemotes(graph, name) {
  return (graph.nodes[name]?.data.targets?.build?.dependsOn ?? []).flatMap(
    (entry) =>
      typeof entry === "object" && entry.target === "build"
        ? (entry.projects ?? [])
        : [],
  );
}

/** `roots` and every remote they compose, through the federated builds. */
function composedClosure(graph, roots) {
  const reached = new Set();
  const pending = [...roots];
  while (pending.length > 0) {
    const name = pending.pop();
    if (reached.has(name)) continue;
    if (!graph.nodes[name])
      throw new Error(`the project graph has no project named ${name}`);
    reached.add(name);
    pending.push(...composedRemotes(graph, name));
  }
  return reached;
}

/**
 * Each route and the projects whose builds decide what it serves: its owning
 * remote, the remotes that one composes, and the host.
 */
export function routeProjects(graph, routes) {
  const host = hostProject(graph);
  return Object.fromEntries(
    routes.map((route) => {
      // A route the contract names no remote for is Home's, the host's index.
      const owner = route.remote ?? "home";
      return [
        route.path,
        [...new Set([host, ...composedClosure(graph, [owner])])].sort(),
      ];
    }),
  );
}

/**
 * The routes in the route contract's order whose projects include one with a
 * `build` task Nx reports affected.
 */
export function selectRoutes({ graph, routes, affectedBuilds }) {
  const reached = new Set(affectedBuilds);
  const projects = routeProjects(graph, routes);
  return routes
    .map(({ path: route }) => route)
    .filter((route) => projects[route].some((name) => reached.has(name)));
}

/** The projects whose `build` task Nx reports affected between two commits. */
export function affectedBuildsBetween(base, head, cwd = workspace) {
  revision.parse(base);
  revision.parse(head);
  for (const commit of [base, head])
    execFileSync("git", ["rev-parse", "--verify", `${commit}^{commit}`], {
      cwd,
      env: toolEnvironment(),
      stdio: ["ignore", "ignore", "pipe"],
    });
  return affectedSchema.parse(
    JSON.parse(
      execFileSync(
        "bun",
        [
          "x",
          "nx",
          "show",
          "projects",
          "--affected",
          "--with-target=build",
          `--base=${base}`,
          `--head=${head}`,
          "--json",
        ],
        {
          cwd,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
          // Task granularity for this one query; see the comment at the top.
          env: toolEnvironment({ NX_LEGACY_AFFECTED: "false" }),
        },
      ),
    ),
  );
}

/**
 * The environment variables naming the range `just budgets` hands to
 * tooling-perf:lighthouse on the affected tier, and clears on the full sweep.
 * lighthouse-scores.mjs reads exactly these; lighthouse-scores.spec.ts fails
 * when the justfile's budgets recipe sets any other name.
 */
export const rangeVariables = Object.freeze({
  base: "PERF_LIGHTHOUSE_BASE",
  head: "PERF_LIGHTHOUSE_HEAD",
});

/**
 * The routes to measure: every route without a range, which is how the base
 * branch's full sweep measures, and the affected ones with `base` and `head`.
 */
export function routesToMeasure({ base, head, cwd = workspace } = {}) {
  const routes = siteRoutes(cwd);
  if (base === undefined) return routes.map(({ path: route }) => route);
  const graph = readProjectGraph(cwd);
  return selectRoutes({
    graph,
    routes,
    affectedBuilds: affectedBuildsBetween(base, head ?? "HEAD", cwd),
  });
}

function parseArgs(values) {
  const options = {};
  for (let index = 0; index < values.length; index += 2) {
    const [name, value] = [values[index], values[index + 1]];
    if (name !== "--base" && name !== "--head")
      throw new Error(`unknown argument ${name}; pass --base and --head`);
    if (value === undefined) throw new Error(`${name} requires a commit`);
    options[name.slice(2)] = revision.parse(value);
  }
  if (options.head !== undefined && options.base === undefined)
    throw new Error("--head requires --base");
  return options;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const routes = routesToMeasure(parseArgs(process.argv.slice(2)));
    process.stdout.write(`${JSON.stringify(routes)}\n`);
  } catch (error) {
    process.stderr.write(
      `lighthouse-routes: ${error instanceof Error ? error.message : String(error)}; pass --base and --head as commits this clone has, or neither to select every route\n`,
    );
    process.exitCode = 1;
  }
}
