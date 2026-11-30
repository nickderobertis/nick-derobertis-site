import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { childEnvironment } from "./child-environment.mjs";
import { rangeVariables } from "./lighthouse-routes.mjs";

/**
 * The names and paths tooling-perf's commands share with their callers, which
 * a shell string cannot import: the range variables `just budgets` sets and
 * lighthouse-scores.mjs reads, and the files each target writes beside the
 * outputs Nx caches for it. Each check fails when one side changes alone.
 */

const workspace = path.resolve(import.meta.dirname, "../..");

const projectSchema = z.object({
  targets: z.record(
    z.string(),
    z.object({
      outputs: z.array(z.string()).optional(),
      options: z.object({ command: z.string() }).partial().optional(),
    }),
  ),
});

describe("tooling-perf contracts", () => {
  it("sets in `just budgets` exactly the range variables lighthouse-scores.mjs reads, on both tiers", () => {
    const recipe = execFileSync("just", ["--show", "budgets"], {
      cwd: workspace,
      encoding: "utf8",
      env: childEnvironment({ required: ["PATH"] }),
    });
    const { base, head } = rangeVariables;

    const named = new Set(recipe.match(/PERF_LIGHTHOUSE_[A-Z_]+/g));
    expect([...named].sort()).toEqual([base, head].sort());
    // The full sweep clears the range; the affected tier hands it over.
    expect(recipe).toContain(`${base}= ${head}= `);
    expect(recipe).toContain(`${base}="$base" ${head}="$head" `);
  });

  it("writes each file a target declares as its Nx output, at that literal path", () => {
    const project = projectSchema.parse(
      JSON.parse(
        readFileSync(path.join(workspace, "scripts/perf/project.json"), "utf8"),
      ),
    );

    for (const name of ["e2e", "lighthouse", "budgets"]) {
      const target = project.targets[name];
      const command = target?.options?.command ?? "";
      expect(command, name).not.toMatch(/\{(args|options)\./);
      expect(target?.outputs?.length, name).toBeGreaterThan(0);
      for (const output of target?.outputs ?? []) {
        const file = output.replace(/^\{workspaceRoot\}\//, "");
        expect(command, `${name} writes ${file}`).toMatch(
          new RegExp(
            `(=|\\s)${file.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$)`,
          ),
        );
      }
    }
  });
});
