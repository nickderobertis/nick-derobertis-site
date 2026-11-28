import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { z } from "zod";

// Images are encoded once, by `just optimize-images`, and committed. A build
// that encoded them instead would make every build slower and its output
// depend on the libvips it ran with, so no target that produces what visitors
// are served may reach the pipeline or its encoders.

const encoder = /\boptimize-images\b|\bsharp\b|\bsvgo\b/;
const producingTargets = ["build", "serve", "prerender"];

const targetSchema = z.looseObject({
  dependsOn: z
    .array(
      z.union([
        z.string(),
        z.looseObject({
          target: z.string().optional(),
          projects: z.union([z.string(), z.array(z.string())]).optional(),
        }),
      ]),
    )
    .optional(),
  options: z.looseObject({ command: z.string().optional() }).optional(),
});
const graphSchema = z.object({
  graph: z.object({
    nodes: z.record(
      z.string(),
      z.object({
        type: z.string(),
        data: z.looseObject({
          root: z.string(),
          targets: z.record(z.string(), targetSchema).optional(),
        }),
      }),
    ),
  }),
});
type ProjectGraph = z.infer<typeof graphSchema>;

/**
 * Each build, serve or prerender target of an app or library that depends on
 * the image pipeline's target or project, or whose command runs an encoder.
 */
function encodingTargets(graph: ProjectGraph) {
  return Object.entries(graph.graph.nodes)
    .filter(([, node]) => node.type === "app" || node.type === "lib")
    .flatMap(([project, node]) =>
      Object.entries(node.data.targets ?? {})
        .filter(([name]) => producingTargets.includes(name))
        .flatMap(([name, target]) => {
          const reasons = (target.dependsOn ?? []).flatMap((dependency) => {
            const described =
              typeof dependency === "string"
                ? dependency
                : `${[dependency.projects ?? []].flat().join(",")}:${dependency.target ?? ""}`;
            return encoder.test(described) ||
              described.includes("tooling-assets")
              ? [`${project}:${name} depends on ${described}`]
              : [];
          });
          const command = target.options?.command;
          if (command && encoder.test(command))
            reasons.push(`${project}:${name} runs ${command}`);
          return reasons;
        }),
    );
}

let graph: ProjectGraph;
const scratch = mkdtempSync(join(tmpdir(), "image-encoding-"));

beforeAll(() => {
  const file = join(scratch, "graph.json");
  execFileSync("bun", ["x", "nx", "graph", `--file=${file}`], {
    stdio: "ignore",
  });
  graph = graphSchema.parse(JSON.parse(readFileSync(file, "utf8")));
});

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

describe("builds do no image encoding", () => {
  test("no build, serve or prerender target of an app or library reaches the pipeline or an encoder", () => {
    const checked = Object.values(graph.graph.nodes).filter(
      (node) => node.type === "app" && node.data.targets?.build,
    );
    expect(checked.length).toBeGreaterThan(0);
    expect(encodingTargets(graph)).toEqual([]);
  });

  test("names a build that depends on the pipeline and a prerender that runs an encoder", () => {
    const fixture: ProjectGraph = {
      graph: {
        nodes: {
          research: {
            type: "app",
            data: {
              root: "apps/research",
              targets: {
                build: {
                  dependsOn: [
                    "^build",
                    { target: "optimize-images", projects: ["tooling-assets"] },
                  ],
                },
                prerender: {
                  options: { command: "node scripts/encode.mjs --with sharp" },
                },
                test: { options: { command: "vitest run" } },
              },
            },
          },
        },
      },
    };
    expect(encodingTargets(fixture)).toEqual([
      "research:build depends on tooling-assets:optimize-images",
      "research:prerender runs node scripts/encode.mjs --with sharp",
    ]);
  });

  test("no app or library declares an encoder, and only the workspace's devDependencies hold them", () => {
    const manifests = Object.values(graph.graph.nodes)
      .filter((node) => node.type === "app" || node.type === "lib")
      .map((node) => join(node.data.root, "package.json"));
    for (const manifest of manifests) {
      const declared = readFileSync(manifest, "utf8");
      expect(declared, manifest).not.toMatch(/"(?:sharp|svgo)"/);
    }
    const root = z
      .looseObject({
        dependencies: z.record(z.string(), z.string()),
        devDependencies: z.record(z.string(), z.string()),
      })
      .parse(JSON.parse(readFileSync("package.json", "utf8")));
    expect(Object.keys(root.dependencies)).not.toContain("sharp");
    expect(Object.keys(root.dependencies)).not.toContain("svgo");
    expect(root.devDependencies.sharp).toMatch(/^\d+\.\d+\.\d+$/);
    expect(root.devDependencies.svgo).toMatch(/^\d+\.\d+\.\d+$/);
  });

  test("no source under apps/ or libs/ imports an encoder", () => {
    const search = spawnSync(
      "git",
      [
        "grep",
        "-lE",
        "from ['\"](sharp|svgo)['\"]|require\\(['\"](sharp|svgo)['\"]\\)",
        "--",
        "apps",
        "libs",
      ],
      { encoding: "utf8" },
    );
    // git grep exits 1, and prints nothing, when no file matches.
    expect(search.stdout).toBe("");
    expect(search.status).toBe(1);
  });
});
