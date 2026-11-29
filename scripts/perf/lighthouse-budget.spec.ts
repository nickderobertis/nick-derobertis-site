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
const categories = ["performance", "accessibility", "best-practices", "seo"];
const presets = ["mobile", "desktop"] as const;

const listReport = z.object({
  budgets: z.array(
    z.object({
      id: z.string(),
      labels: z.array(z.string()),
      threshold: z.number(),
      command: z.array(z.string()),
    }),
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

/** Each registered Lighthouse floor, read back by onebudgetspec. */
const registered = listReport.parse(
  JSON.parse(
    spawnSync(
      "bun",
      ["x", "onebudgetspec", "list", "scripts/perf/budgets.yaml", "--json"],
      { cwd: workspace, encoding: "utf8" },
    ).stdout,
  ),
).budgets;
const floors = registered.flatMap(({ id, command, threshold }) => {
  const at = command.indexOf("score");
  if (at === -1) return [];
  // score <file> <route> <preset> <category>, as each floor's command names it.
  const [, , route, preset, category] = z
    .tuple([z.string(), z.string(), z.string(), z.string(), z.string()])
    .parse(command.slice(at));
  return [{ id, route, preset, category, threshold }];
});
const wall = registered.find(({ command }) => command.includes("wall"));
const imageBudget = registered.find(
  ({ id }) => id === "route-image-transfer-bytes",
);
const routes = [...new Set(floors.map(({ route }) => route))];

type Cell = { route: string; preset: string; category: string };
/** A result file scoring every measured cell at its floor plus `offset`. */
function results(
  measured: string[],
  offset: (cell: Cell) => number = () => 0,
  wallSeconds = 1,
) {
  const runs = 3;
  return {
    schemaVersion: 1,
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
    wallSeconds,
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
  const saved = path.join(root, "budget-results.json");
  const result = spawnSync(
    "bash",
    ["-c", command.replace("{args.resultsFile}", saved)],
    {
      cwd: root,
      encoding: "utf8",
      env: {
        // llmlint: ignore[boundary_inputs_validated] Forwarded to bash, never read here; the command needs PATH and HOME, with this workspace's installed binaries first on PATH as Nx puts them.
        ...process.env,
        PATH: `${path.join(workspace, "node_modules/.bin")}:${process.env.PATH}`,
      },
    },
  );
  const report = existsSync(saved)
    ? checkReport.parse(JSON.parse(readFileSync(saved, "utf8")))
    : undefined;
  return { ...result, report };
}

describe("lighthouse category budgets", () => {
  it("registers a floor for each route, preset and category, and a wall-time ceiling", () => {
    expect(routes.sort()).toEqual(
      ["/", "/bio", "/courses", "/research", "/software"].sort(),
    );
    expect(floors).toHaveLength(routes.length * presets.length * 4);
    for (const { threshold } of floors) {
      expect(threshold).toBeGreaterThan(0);
      expect(threshold).toBeLessThanOrEqual(100);
    }
    expect(wall?.threshold).toBeGreaterThan(0);
  });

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
    expect(lighthouse).toHaveLength(floors.length + 1);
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
    expect(JSON.parse(over?.[0]?.detail ?? "")).toMatchObject(below);
  });

  it("judges only the routes the range measured, skipping the rest", () => {
    const { status, stderr, report } = check(
      budgetTree(results(["/research"])),
    );

    expect(status, stderr).toBe(0);
    const judged = report?.results
      .map(({ id }) => id)
      .filter((id) => id.startsWith("lighthouse-") && id !== wall?.id);
    expect(judged).toHaveLength(presets.length * 4);
    expect(judged?.every((id) => id.startsWith("lighthouse-research-"))).toBe(
      true,
    );
  });

  it("rejects a measurement slower than its wall-time ceiling", () => {
    const { status, report } = check(
      budgetTree(results(routes, () => 0, (wall?.threshold ?? 0) + 1)),
    );

    expect(status).toBe(1);
    expect(
      report?.results
        .filter(({ verdict }) => verdict === "over")
        .map(({ id }) => id),
    ).toEqual([wall?.id]);
  });

  it("fails with the next step when no result file was written", () => {
    const { status, stderr } = check(budgetTree(undefined));

    expect(status).not.toBe(0);
    expect(stderr).toContain(`${resultsPath} is missing or invalid`);
    expect(stderr).toContain("run bun x nx run tooling-perf:lighthouse");
  });
});
