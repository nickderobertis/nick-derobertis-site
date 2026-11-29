import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { parseSiteRoutes } from "@site/route-state";
import { z } from "zod";

// llmlint: ignore-file[changed_behavior_has_e2e] This Node CLI has no browser interface: it prints the routes the Lighthouse budgets measure for a push range. lighthouse-routes.spec.ts drives it as a real subprocess over the real Nx project graph and real commits.

/**
 * Which of the shell's routes a change reaches, read from Nx.
 *
 * A route is what one remote renders inside the host: its owning remote, the
 * child remotes that remote composes (Home's seven panes), every project those
 * depend on in the project graph, and the libraries the host renders every
 * route through. A route is selected when Nx reports any project of that set
 * affected for the range, or when the change touches the host's own files.
 *
 * The host itself is the one project whose affectedness is not taken from Nx:
 * its `lint` target owns the workspace-wide `eslint .`, whose inputs are every
 * TypeScript file, so Nx reports it affected for nearly any change and would
 * select every route for an edit to one remote. Its own root, from the same
 * graph, is what says the host changed.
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
    dependencies: z.record(
      projectName,
      z.array(z.object({ target: z.string() }).passthrough()),
    ),
  }),
});
const affectedSchema = z.array(projectName);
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

/**
 * `roots` and every project they reach through the graph's dependencies, and,
 * with `federated`, through the remotes each composes.
 */
function closure(graph, roots, federated = true) {
  const reached = new Set();
  const pending = [...roots];
  while (pending.length > 0) {
    const name = pending.pop();
    if (reached.has(name)) continue;
    if (!graph.nodes[name])
      throw new Error(`the project graph has no project named ${name}`);
    reached.add(name);
    pending.push(
      ...(graph.dependencies[name] ?? []).map(({ target }) => target),
      ...(federated ? composedRemotes(graph, name) : []),
    );
  }
  return reached;
}

/**
 * Each route and the projects deciding what it renders, the host excluded:
 * its own changes are read from its root rather than from Nx.
 */
export function routeProjects(graph, routes) {
  const host = hostProject(graph);
  // The host's own dependencies, without the route remotes it composes: each
  // route is reached through its own remote alone.
  const hostLibraries = [...closure(graph, [host], false)].filter(
    (name) => name !== host,
  );
  return Object.fromEntries(
    routes.map((route) => {
      // A route the contract names no remote for is Home's, the host's index.
      const owner = route.remote ?? "home";
      const projects = new Set([
        ...closure(graph, [owner]),
        ...closure(graph, hostLibraries, false),
      ]);
      projects.delete(host);
      return [route.path, [...projects].sort()];
    }),
  );
}

/**
 * The routes `affected` reaches, in the route contract's order: every route
 * when the host's own files changed, otherwise each route one of whose
 * projects Nx reports affected.
 */
export function selectRoutes({ graph, routes, affected, changedFiles }) {
  const host = hostProject(graph);
  const hostRoot = `${graph.nodes[host].data.root.replace(/\/$/, "")}/`;
  const hostChanged = changedFiles.some((file) => file.startsWith(hostRoot));
  const reached = new Set(affected);
  const projects = routeProjects(graph, routes);
  return routes
    .map(({ path: route }) => route)
    .filter(
      (route) =>
        hostChanged || projects[route].some((name) => reached.has(name)),
    );
}

/** What Nx reports affected between two commits, and the files that changed. */
export function affectedBetween(base, head, cwd = workspace) {
  revision.parse(base);
  revision.parse(head);
  for (const commit of [base, head])
    execFileSync("git", ["rev-parse", "--verify", `${commit}^{commit}`], {
      cwd,
      stdio: ["ignore", "ignore", "pipe"],
    });
  const affected = affectedSchema.parse(
    JSON.parse(
      execFileSync(
        "bun",
        [
          "x",
          "nx",
          "show",
          "projects",
          "--affected",
          `--base=${base}`,
          `--head=${head}`,
          "--json",
        ],
        { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
      ),
    ),
  );
  // The same comparison Nx makes: the head against its merge base with base.
  const mergeBase = execFileSync("git", ["merge-base", base, head], {
    cwd,
    encoding: "utf8",
  }).trim();
  const changedFiles = execFileSync(
    "git",
    ["diff", "--name-only", "--no-renames", mergeBase, head],
    { cwd, encoding: "utf8" },
  )
    .split("\n")
    .filter((file) => file !== "");
  return { affected, changedFiles };
}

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
    ...affectedBetween(base, head ?? "HEAD", cwd),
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
