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
 * fixture at the paths the budget names, so only the figure varies.
 */

const workspace = path.resolve(import.meta.dirname, "../..");
const telemetryPath = "dist/telemetry/tooling-perf/route-image-bytes.json";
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
    "/bio": routeImages(90_000, "story-cover-1920.0123456789abcdef.avif"),
    "/research": routeImages(
      120_000,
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
    ["x", "onebudgetspec", "check", "scripts/perf/budgets.yaml", "--json"],
    { cwd: root, encoding: "utf8" },
  );
  const [budget] = checkReport.parse(JSON.parse(result.stdout)).results;
  return { status: result.status, budget };
}

describe("route-image-transfer-bytes", () => {
  it("is within its threshold when the heaviest route is, reporting every route", () => {
    const { status, budget } = check(
      budgetTree(JSON.stringify(telemetry(400_000))),
    );

    expect(status).toBe(0);
    expect(budget).toMatchObject({
      id: "route-image-transfer-bytes",
      verdict: "within",
      actual: 400_000,
      threshold: 614_400,
    });
    expect(JSON.parse(budget?.detail ?? "")).toEqual({
      heaviestRoute: "/",
      routes: telemetry(400_000).routes,
    });
  });

  it("is over its threshold when the heaviest route is, naming that route", () => {
    const { status, budget } = check(
      budgetTree(JSON.stringify(telemetry(700_000))),
    );

    expect(status).toBe(1);
    expect(budget).toMatchObject({ verdict: "over", actual: 700_000 });
    expect(JSON.parse(budget?.detail ?? "")).toMatchObject({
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
    const root = budgetTree(JSON.stringify(telemetry(400_000)));
    const result = spawnSync(
      process.execPath,
      [
        path.join(workspace, "scripts/perf/route-image-bytes.mjs"),
        telemetryPath,
      ],
      { cwd: root, encoding: "utf8" },
    );

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toBe("400000 image bytes on /, the heaviest route\n");
  });
});
