import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { childEnvironment, nxVariables } from "./child-environment.mjs";

/**
 * lighthouse-scores.mjs as tooling-perf:lighthouse runs it, over this
 * workspace's real Nx graph. A range no route's build reaches is the one
 * measurement that needs no browser, so the spec drives that one end to end:
 * the command measures nothing and still writes a valid result file naming
 * every route as unmeasured. lighthouse-scores.browser.spec.ts drives the
 * real-browser measurement; lighthouse-budget.spec.ts drives the budgets
 * reading its file.
 */

const workspace = path.resolve(import.meta.dirname, "../..");
// The command writes only inside the workspace, so its scratch output does too.
const scratchRoot = path.join(workspace, "dist/telemetry/tooling-perf");

function scratchFile() {
  mkdirSync(scratchRoot, { recursive: true });
  return path.join(
    mkdtempSync(path.join(scratchRoot, "lighthouse-scores-")),
    "scores.json",
  );
}
const script = path.join(workspace, "scripts/perf/lighthouse-scores.mjs");
const resultSchema = z.object({
  schemaVersion: z.literal(2),
  scope: z.object({ mode: z.string(), base: z.string(), head: z.string() }),
  routes: z.record(z.string(), z.unknown()),
  unmeasuredRoutes: z.array(z.string()),
  wallSeconds: z.number().nonnegative(),
  lighthouse: z.string(),
});

function measure(args: string[], env: Record<string, string> = {}) {
  return spawnSync(
    process.execPath,
    ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", script, ...args],
    {
      cwd: workspace,
      encoding: "utf8",
      env: childEnvironment({
        optional: nxVariables,
        set: { NX_DAEMON: "false", ...env },
      }),
    },
  );
}

describe("lighthouse-scores", () => {
  it("measures nothing for a range no route's build reaches, recording every route as unmeasured", () => {
    const out = scratchFile();
    const result = measure(["--out", out], {
      PERF_LIGHTHOUSE_BASE: "HEAD",
      PERF_LIGHTHOUSE_HEAD: "HEAD",
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toMatch(
      /^Lighthouse measured 0 of 5 routes in [0-9.]+s; the range reached none\n$/,
    );
    const written = resultSchema.parse(JSON.parse(readFileSync(out, "utf8")));
    expect(written).toMatchObject({
      scope: { mode: "affected", base: "HEAD", head: "HEAD" },
      routes: {},
      unmeasuredRoutes: ["/", "/bio", "/research", "/software", "/courses"],
      lighthouse: "not run",
    });
  });

  it("refuses no runs, a route the shell does not declare, and an unknown preset, writing nothing", () => {
    for (const args of [
      ["--runs", "0"],
      ["--route", "/blog"],
      ["--preset", "tablet"],
    ]) {
      const out = scratchFile();
      const result = measure(["--out", out, ...args]);

      expect(result.status, args.join(" ")).toBe(1);
      expect(result.stderr).toContain(
        "rerun bun x nx run tooling-perf:lighthouse",
      );
      expect(existsSync(out)).toBe(false);
    }
  });

  it("refuses a head without a base, and a missing result path", () => {
    const headOnly = measure(["--out", "scores.json"], {
      PERF_LIGHTHOUSE_HEAD: "HEAD",
    });
    expect(headOnly.status).toBe(1);
    expect(headOnly.stderr).toContain(
      "PERF_LIGHTHOUSE_HEAD is set without PERF_LIGHTHOUSE_BASE",
    );

    const noOut = measure([]);
    expect(noOut.status).toBe(1);
    expect(noOut.stderr).toContain("--out names the result file to write");
  });

  it("refuses an empty result or raw path, and one outside the workspace, writing nothing", () => {
    const emptyOut = measure(["--out", ""]);
    expect(emptyOut.status).toBe(1);
    expect(emptyOut.stderr).toContain("--out must name a path");

    const outside = path.join(
      mkdtempSync(path.join(tmpdir(), "lighthouse-scores-")),
      "scores.json",
    );
    const escaped = measure(["--out", outside]);
    expect(escaped.status).toBe(1);
    expect(escaped.stderr).toContain(
      `--out must name a path inside the workspace ${workspace}`,
    );
    expect(existsSync(outside)).toBe(false);

    const emptyRaw = measure(["--out", scratchFile(), "--raw-dir", " "]);
    expect(emptyRaw.status).toBe(1);
    expect(emptyRaw.stderr).toContain("--raw-dir must name a path");

    const rawOutside = measure(["--out", scratchFile(), "--raw-dir", "../raw"]);
    expect(rawOutside.status).toBe(1);
    expect(rawOutside.stderr).toContain(
      "--raw-dir must name a path inside the workspace",
    );
  });
});
