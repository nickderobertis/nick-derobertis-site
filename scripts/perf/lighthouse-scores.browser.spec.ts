import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { childEnvironment } from "./child-environment.mjs";
import { categories, resultsSchema } from "./lighthouse-results.mjs";

/**
 * lighthouse-scores.mjs measuring the composed production artifact in the
 * Chromium Playwright installs, as tooling-perf:lighthouse runs it, narrowed
 * to its cheapest real measurement: one route, one preset, one run. The e2e
 * target this runs under builds the artifact first.
 */

const workspace = path.resolve(import.meta.dirname, "../..");
const script = path.join(workspace, "scripts/perf/lighthouse-scores.mjs");
const scratchRoot = path.join(workspace, "dist/telemetry/tooling-perf");

describe("lighthouse-scores against the composed site", () => {
  it("writes the four category scores of one route at one preset", () => {
    mkdirSync(scratchRoot, { recursive: true });
    const out = path.join(
      mkdtempSync(path.join(scratchRoot, "lighthouse-probe-")),
      "scores.json",
    );

    const result = spawnSync(
      process.execPath,
      [
        "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
        script,
        "--out",
        out,
        "--route",
        "/bio",
        "--preset",
        "desktop",
        "--runs",
        "1",
      ],
      {
        cwd: workspace,
        encoding: "utf8",
        timeout: 180_000,
        // Chromium's location, profile and temporary paths, nothing else.
        env: childEnvironment({
          optional: [
            "CHROME_PATH",
            "PLAYWRIGHT_BROWSERS_PATH",
            "TMPDIR",
            "XDG_CACHE_HOME",
            "XDG_CONFIG_HOME",
            "LANG",
          ],
        }),
      },
    );

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toMatch(
      /^Lighthouse measured 1 of 5 routes in [0-9.]+s: \/bio\n$/,
    );
    const written = resultsSchema.parse(JSON.parse(readFileSync(out, "utf8")));
    expect(written.schemaVersion).toBe(2);
    expect(written.runs).toBe(1);
    expect(written.lighthouse).not.toBe("not run");
    // llmlint: ignore[tests_hold_no_nonfunctional_thresholds] A liveness check that Lighthouse really reported this host's benchmark, not a performance budget: lighthouse-scores.mjs writes 0 when no run reported one, which resultsSchema accepts.
    expect(written.environment.benchmarkIndex).toBeGreaterThan(0);
    expect(Object.keys(written.routes)).toEqual(["/bio"]);
    expect(written.unmeasuredRoutes).toEqual([
      "/",
      "/research",
      "/software",
      "/courses",
    ]);
    const bio = written.routes["/bio"];
    expect(bio?.mobile).toBeUndefined();
    expect(bio?.desktop?.samples).toHaveLength(1);
    expect(Object.keys(bio?.desktop?.median ?? {}).sort()).toEqual(
      [...categories].sort(),
    );
    for (const category of categories) {
      // llmlint: ignore[tests_hold_no_nonfunctional_thresholds] A liveness check that Lighthouse really audited /bio, not a performance budget: a run that audited nothing scores 0, which resultsSchema accepts; the floors are judged only by onebudgetspec over budgets.yaml.
      expect(bio?.desktop?.median[category]).toBeGreaterThan(0);
    }
  }, 200_000);
});
