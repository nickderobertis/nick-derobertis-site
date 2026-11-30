import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { childEnvironment, nxVariables } from "./child-environment.mjs";
import { registeredFloors } from "./lighthouse-floors.mjs";
import {
  categories,
  presets,
  scoreDetailSchema,
} from "./lighthouse-results.mjs";
import { siteRoutes } from "./lighthouse-routes.mjs";

/**
 * The Lighthouse budgets as `just budgets` runs them: tooling-perf's own
 * `budgets` command, read from its project.json, run over the registered
 * budgets.yaml by the pinned onebudgetspec. Each scenario lays the registered
 * file and the scripts beside a result file at the path the budgets name, so
 * only the scores vary, and every score is placed relative to a floor
 * onebudgetspec reads from that registered file: the spec holds no floor of
 * its own.
 */

const workspace = path.resolve(import.meta.dirname, "../..");
const resultsPath = "dist/telemetry/tooling-perf/lighthouse-scores.json";
const imagesPath = "dist/telemetry/tooling-perf/route-image-bytes.json";

const listReport = z.object({
  budgets: z.array(
    z.object({ id: z.string(), threshold: z.number() }).passthrough(),
  ),
});
const checkReport = z.object({
  results: z.array(
    z.object({
      id: z.string(),
      verdict: z.string(),
      actual: z.number().nullable(),
      threshold: z.number(),
      detail: z.string().nullable(),
      error: z.string().nullable(),
    }),
  ),
});
const projectSchema = z.object({
  targets: z.object({
    budgets: z.object({
      options: z.object({ command: z.string().min(1) }),
    }),
  }),
});

/** What the budgets command, onebudgetspec and the scripts it runs read. */
const toolEnvironment = childEnvironment({
  optional: nxVariables,
  set: {
    // This workspace's installed binaries first, as Nx puts them.
    PATH: `${path.join(workspace, "node_modules/.bin")}:${childEnvironment().PATH}`,
  },
});

/** Each registered budget, read back by onebudgetspec. */
const registered = listReport.parse(
  JSON.parse(
    spawnSync(
      "bun",
      ["x", "onebudgetspec", "list", "scripts/perf/budgets.yaml", "--json"],
      { cwd: workspace, encoding: "utf8", env: toolEnvironment },
    ).stdout,
  ),
).budgets;
const floors = registeredFloors(registered);
const imageBudget = registered.find(
  ({ id }) => id === "route-image-transfer-bytes",
);
// The shell's route contract, which lighthouse-floors.spec.ts holds every
// registered floor to.
const routes = siteRoutes().map(({ path: route }) => route);

type Cell = { route: string; preset: string; category: string };
/** A result file scoring every measured cell at its floor plus `offset`. */
function results(measured: string[], offset: (cell: Cell) => number = () => 0) {
  const runs = 3;
  return {
    schemaVersion: 2,
    capturedAt: "2026-11-29T12:00:00.000Z",
    lighthouse: "13.6.0",
    environment: {
      cpus: 4,
      memoryGiB: 16,
      node: "v26.5.0",
      userAgent: "fixture",
      benchmarkIndex: 1500,
    },
    runs,
    scope: { mode: "affected", base: "base", head: "HEAD" },
    routes: Object.fromEntries(
      measured.map((route) => [
        route,
        Object.fromEntries(
          presets.map((preset) => {
            const median = Object.fromEntries(
              categories.map((category) => {
                const floor = floors.find(
                  (cell) =>
                    cell.route === route &&
                    cell.preset === preset &&
                    cell.category === category,
                );
                if (!floor)
                  throw new Error(
                    `no floor for ${route} ${preset} ${category}`,
                  );
                return [
                  category,
                  Math.min(
                    100,
                    floor.threshold + offset({ route, preset, category }),
                  ),
                ];
              }),
            );
            return [preset, { median, samples: Array(runs).fill(median) }];
          }),
        ),
      ]),
    ),
    unmeasuredRoutes: routes.filter((route) => !measured.includes(route)),
    wallSeconds: 1,
  };
}

/** A scratch tree holding the registered budgets, their scripts and `content`. */
function budgetTree(content: unknown) {
  const root = mkdtempSync(path.join(tmpdir(), "lighthouse-budget-"));
  const perf = path.join(root, "scripts/perf");
  mkdirSync(perf, { recursive: true });
  copyFileSync(
    path.join(workspace, "scripts/perf/budgets.yaml"),
    path.join(perf, "budgets.yaml"),
  );
  // Links, so the scripts resolve their imports from this workspace's install.
  for (const script of [
    "lighthouse-budget.mjs",
    "lighthouse-results.mjs",
    "route-image-bytes.mjs",
  ])
    symlinkSync(
      path.join(workspace, "scripts/perf", script),
      path.join(perf, script),
    );
  mkdirSync(path.join(root, path.dirname(resultsPath)), { recursive: true });
  if (content !== undefined)
    writeFileSync(path.join(root, resultsPath), JSON.stringify(content));
  // The image budget runs in the same check; it is held within here.
  writeFileSync(
    path.join(root, imagesPath),
    JSON.stringify({
      schemaVersion: 1,
      routes: {
        "/": {
          transferBytes: (imageBudget?.threshold ?? 1) - 1,
          requestCount: 1,
          urls: ["http://127.0.0.1:4000/nick-derobertis-site/banner.avif"],
        },
      },
    }),
  );
  return root;
}

/** tooling-perf's own budgets command, run in `root`. */
function check(root: string) {
  const { command } = projectSchema.parse(
    JSON.parse(
      readFileSync(path.join(workspace, "scripts/perf/project.json"), "utf8"),
    ),
  ).targets.budgets.options;
  // The command writes its results at a literal path relative to `root`.
  const saved = path.join(root, "dist/budget-results/tooling-perf.json");
  const result = spawnSync("bash", ["-c", command], {
    cwd: root,
    encoding: "utf8",
    env: toolEnvironment,
  });
  const report = existsSync(saved)
    ? checkReport.parse(JSON.parse(readFileSync(saved, "utf8")))
    : undefined;
  return { ...result, report };
}

describe("lighthouse category budgets", () => {
  it("passes when every measured median is at or above its floor", () => {
    const { status, stderr, report } = check(
      budgetTree(
        results(routes, ({ category }) => (category === "seo" ? 1 : 0)),
      ),
    );

    expect(status, stderr).toBe(0);
    const lighthouse = report?.results.filter(({ id }) =>
      id.startsWith("lighthouse-"),
    );
    expect(lighthouse).toHaveLength(
      routes.length * presets.length * categories.length,
    );
    expect(lighthouse?.every(({ verdict }) => verdict === "within")).toBe(true);
  });

  it("rejects a median below its floor, naming the route, preset and category", () => {
    const below = {
      route: "/bio",
      preset: "mobile",
      category: "accessibility",
    };
    const { status, report } = check(
      budgetTree(
        results(routes, (cell) =>
          cell.route === below.route &&
          cell.preset === below.preset &&
          cell.category === below.category
            ? -1
            : 0,
        ),
      ),
    );

    expect(status).toBe(1);
    const over = report?.results.filter(({ verdict }) => verdict === "over");
    expect(over).toHaveLength(1);
    expect(over?.[0]?.id).toBe("lighthouse-bio-mobile-accessibility");
    expect(
      scoreDetailSchema.parse(JSON.parse(over?.[0]?.detail ?? "")),
    ).toMatchObject(below);
  });

  it("judges only the routes the range measured, skipping the rest", () => {
    const { status, stderr, report } = check(
      budgetTree(results(["/research"])),
    );

    expect(status, stderr).toBe(0);
    const judged = report?.results
      .map(({ id }) => id)
      .filter((id) => id.startsWith("lighthouse-"));
    expect(judged).toHaveLength(presets.length * categories.length);
    expect(judged?.every((id) => id.startsWith("lighthouse-research-"))).toBe(
      true,
    );
  });

  it("refuses a probe of fewer runs or one preset, which no budget can judge", () => {
    const full = results(["/research"]);
    const fewRuns = {
      ...full,
      runs: 1,
      routes: Object.fromEntries(
        Object.entries(full.routes).map(([route, byPreset]) => [
          route,
          Object.fromEntries(
            Object.entries(byPreset).map(([preset, { median }]) => [
              preset,
              { median, samples: [median] },
            ]),
          ),
        ]),
      ),
    };
    const onePreset = {
      ...full,
      routes: { "/research": { desktop: full.routes["/research"]?.desktop } },
    };

    const runs = check(budgetTree(fewRuns));
    expect(runs.status).not.toBe(0);
    expect(runs.stderr).toContain(
      "holds 1 runs; a budget judges the median of at least 3",
    );
    const preset = check(budgetTree(onePreset));
    expect(preset.status).not.toBe(0);
    expect(preset.stderr).toContain(
      "/research has no mobile measurement; a budget judges every preset",
    );
  });

  it("refuses a result written under the previous schema version", () => {
    const { status, stderr } = check(
      budgetTree({ ...results(["/research"]), schemaVersion: 1 }),
    );

    expect(status).not.toBe(0);
    expect(stderr).toContain(`${resultsPath} is missing or invalid`);
    expect(stderr).toContain("schemaVersion");
  });

  it("refuses a measured route the shell does not declare", () => {
    const full = results(["/research"]);
    const { status, stderr } = check(
      budgetTree({
        ...full,
        routes: { ...full.routes, "/blog": full.routes["/research"] },
      }),
    );

    expect(status).not.toBe(0);
    expect(stderr).toContain(`${resultsPath} is missing or invalid`);
  });

  it("refuses an unmeasured route the shell does not declare", () => {
    const { status, stderr } = check(
      budgetTree({
        ...results(["/research"]),
        unmeasuredRoutes: ["--exclude-label host"],
      }),
    );

    expect(status).not.toBe(0);
    expect(stderr).toContain(`${resultsPath} is missing or invalid`);
  });

  it("refuses a measured route also listed as unmeasured, rather than excluding its budgets", () => {
    const below = results(["/research"], () => -20);
    const { status, stderr } = check(
      budgetTree({
        ...below,
        unmeasuredRoutes: [...below.unmeasuredRoutes, "/research"],
      }),
    );

    expect(status).not.toBe(0);
    expect(stderr).toContain(`${resultsPath} is missing or invalid`);
    expect(stderr).toContain("/research is both measured and unmeasured");
  });

  it("points a malformed budget row at budgets.yaml, not at remeasuring", () => {
    const root = budgetTree(results(["/research"]));
    const script = path.join(root, "scripts/perf/lighthouse-budget.mjs");
    const file = path.join(root, resultsPath);
    const run = (...args: string[]) =>
      spawnSync(process.execPath, [script, ...args], {
        encoding: "utf8",
        env: toolEnvironment,
      });

    for (const bad of [
      run("score", file, "/research", "tablet", "performance"),
      run("score", file, "/research", "mobile", "speed"),
      run("score", file, "/talks", "mobile", "performance"),
      run("score", file),
    ]) {
      expect(bad.status).not.toBe(0);
      expect(bad.stderr).toContain(
        "correct the budget's command in scripts/perf/budgets.yaml",
      );
      expect(bad.stderr).not.toContain("tooling-perf:lighthouse");
    }
  });

  it("fails with the next step when no result file was written", () => {
    const { status, stderr } = check(budgetTree(undefined));

    expect(status).not.toBe(0);
    expect(stderr).toContain(`${resultsPath} is missing or invalid`);
    expect(stderr).toContain("run bun x nx run tooling-perf:lighthouse");
  });
});
