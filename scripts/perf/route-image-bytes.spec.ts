import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";

/**
 * The `route-image-transfer-bytes` budget as `just budgets` runs it: the
 * registered `budgets.yaml` checked by the pinned onebudgetspec, whose command
 * runs route-image-bytes.mjs over the telemetry the real-browser audit writes.
 * Each scenario lays the registered file and the script beside a telemetry
 * fixture at the paths the budget names, so only the figure varies. Every
 * figure is placed relative to the threshold onebudgetspec reads from that
 * registered file, so the spec holds no number of its own.
 */

const workspace = path.resolve(import.meta.dirname, "../..");
const telemetryPath = "dist/telemetry/tooling-perf/route-image-bytes.json";
const budgetId = "route-image-transfer-bytes";
const listReport = z.object({
  budgets: z.array(
    z.object({ id: z.string(), threshold: z.number().int().positive() }),
  ),
});

/** The registered budget's threshold, as onebudgetspec reads it from its file. */
function registeredThreshold() {
  const result = spawnSync(
    "bun",
    ["x", "onebudgetspec", "list", "scripts/perf/budgets.yaml", "--json"],
    { cwd: workspace, encoding: "utf8" },
  );
  const budget = listReport
    .parse(JSON.parse(result.stdout))
    .budgets.find(({ id }) => id === budgetId);
  if (budget === undefined) {
    throw new Error(`scripts/perf/budgets.yaml registers no ${budgetId}`);
  }
  return budget.threshold;
}

const threshold = registeredThreshold();
const withinBytes = threshold - 1;
const overBytes = threshold + 1;

const checkReport = z.object({
  results: z.array(
    z.object({
      id: z.string(),
      verdict: z.string(),
      actual: z.number().nullable().optional(),
      threshold: z.number(),
      detail: z.string().nullable().optional(),
      error: z.string().nullable().optional(),
    }),
  ),
});

/** The detail route-image-bytes.mjs reports beside its figure. */
const imageDetail = z.object({
  heaviestRoute: z.string(),
  routes: z.record(
    z.string(),
    z.object({
      transferBytes: z.number().int().nonnegative(),
      requestCount: z.number().int().nonnegative(),
      urls: z.array(z.string()),
    }),
  ),
});

function routeImages(transferBytes: number, image: string) {
  return {
    transferBytes,
    requestCount: 1,
    urls: [`http://127.0.0.1:4000/nick-derobertis-site/${image}`],
  };
}

const telemetry = (homeBytes: number) => ({
  schemaVersion: 1,
  routes: {
    "/": routeImages(homeBytes, "teaching-banner-1280.0123456789abcdef.avif"),
    "/bio": routeImages(
      Math.floor(homeBytes / 3),
      "story-cover-1920.0123456789abcdef.avif",
    ),
    "/research": routeImages(
      Math.floor(homeBytes / 2),
      "research-banner-1920.0123456789abcdef.avif",
    ),
  },
});

/** A scratch tree holding the registered budget, its script and `telemetry`. */
function budgetTree(content: string | undefined) {
  const root = mkdtempSync(path.join(tmpdir(), "route-image-bytes-"));
  const perf = path.join(root, "scripts/perf");
  mkdirSync(perf, { recursive: true });
  copyFileSync(
    path.join(workspace, "scripts/perf/budgets.yaml"),
    path.join(perf, "budgets.yaml"),
  );
  // A link, so the script resolves its imports from this workspace's install.
  symlinkSync(
    path.join(workspace, "scripts/perf/route-image-bytes.mjs"),
    path.join(perf, "route-image-bytes.mjs"),
  );
  if (content !== undefined) {
    mkdirSync(path.dirname(path.join(root, telemetryPath)), {
      recursive: true,
    });
    writeFileSync(path.join(root, telemetryPath), content);
  }
  return root;
}

function check(root: string) {
  const result = spawnSync(
    "bun",
    // Only this budget: the file's Lighthouse budgets read another result
    // file, which lighthouse-budget.spec.ts drives.
    [
      "x",
      "onebudgetspec",
      "check",
      "scripts/perf/budgets.yaml",
      "--id",
      budgetId,
      "--json",
    ],
    { cwd: root, encoding: "utf8" },
  );
  const [budget] = checkReport.parse(JSON.parse(result.stdout)).results;
  return { status: result.status, budget };
}

describe("route-image-transfer-bytes", () => {
  it("is within its threshold when the heaviest route is, reporting every route", () => {
    const { status, budget } = check(
      budgetTree(JSON.stringify(telemetry(withinBytes))),
    );

    expect(status).toBe(0);
    expect(budget).toMatchObject({
      id: budgetId,
      verdict: "within",
      actual: withinBytes,
      threshold,
    });
    expect(imageDetail.parse(JSON.parse(budget?.detail ?? ""))).toEqual({
      heaviestRoute: "/",
      routes: telemetry(withinBytes).routes,
    });
  });

  it("is over its threshold when the heaviest route is, naming that route", () => {
    const { status, budget } = check(
      budgetTree(JSON.stringify(telemetry(overBytes))),
    );

    expect(status).toBe(1);
    expect(budget).toMatchObject({ verdict: "over", actual: overBytes });
    expect(imageDetail.parse(JSON.parse(budget?.detail ?? ""))).toMatchObject({
      heaviestRoute: "/",
    });
  });

  it("errors with the next step when the audit wrote no telemetry", () => {
    const { status, budget } = check(budgetTree(undefined));

    expect(status).toBe(3);
    expect(budget?.verdict).toBe("error");
    expect(budget?.error).toContain(`${telemetryPath} is missing or invalid`);
    expect(budget?.error).toContain("run just e2e-project tooling-perf");
  });

  it("refuses malformed telemetry, naming the file and the recovery", () => {
    const root = budgetTree(JSON.stringify({ schemaVersion: 1, routes: {} }));
    const result = spawnSync(
      process.execPath,
      [
        path.join(workspace, "scripts/perf/route-image-bytes.mjs"),
        telemetryPath,
      ],
      { cwd: root, encoding: "utf8" },
    );

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`${telemetryPath} is missing or invalid`);
    expect(result.stderr).toContain("must record at least one route");
    expect(result.stderr).toContain("run just e2e-project tooling-perf");
  });

  it("prints the figure on one line outside a budget check", () => {
    const root = budgetTree(JSON.stringify(telemetry(withinBytes)));
    const result = spawnSync(
      process.execPath,
      [
        path.join(workspace, "scripts/perf/route-image-bytes.mjs"),
        telemetryPath,
      ],
      { cwd: root, encoding: "utf8" },
    );

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toBe(
      `${withinBytes} image bytes on /, the heaviest route\n`,
    );
  });
});
