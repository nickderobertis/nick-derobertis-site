import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";

/**
 * lighthouse-scores.mjs as tooling-perf:lighthouse runs it, over this
 * workspace's real Nx graph. A range no route's build reaches is the one
 * measurement that needs no browser, so the spec drives that one end to end:
 * the command measures nothing and still writes a valid result file naming
 * every route as unmeasured. The real-browser measurement itself is what the
 * gate's `tooling-perf:lighthouse` target runs; lighthouse-budget.spec.ts
 * drives the budgets reading its file.
 */

const workspace = path.resolve(import.meta.dirname, "../..");
const script = path.join(workspace, "scripts/perf/lighthouse-scores.mjs");
const resultSchema = z.object({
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
      env: {
        // llmlint: ignore[boundary_inputs_validated] Forwarded to the CLI and the Nx it runs, never read here; they need PATH and HOME, and the range the CLI reads is set below.
        ...process.env,
        NX_DAEMON: "false",
        PERF_LIGHTHOUSE_BASE: "",
        PERF_LIGHTHOUSE_HEAD: "",
        ...env,
      },
    },
  );
}

describe("lighthouse-scores", () => {
  it("measures nothing for a range no route's build reaches, recording every route as unmeasured", () => {
    const out = path.join(
      mkdtempSync(path.join(tmpdir(), "lighthouse-scores-")),
      "scores.json",
    );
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

  it("refuses fewer than three runs, writing nothing", () => {
    const out = path.join(
      mkdtempSync(path.join(tmpdir(), "lighthouse-scores-")),
      "scores.json",
    );
    const result = measure(["--out", out, "--runs", "2"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "rerun bun x nx run tooling-perf:lighthouse",
    );
    expect(existsSync(out)).toBe(false);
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
});
