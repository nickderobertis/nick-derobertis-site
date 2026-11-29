import { execFileSync, spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { childEnvironment, nxVariables } from "./child-environment.mjs";
import { siteRoutes } from "./lighthouse-routes.mjs";

/**
 * The Lighthouse budgets' route selection as `tooling-perf:lighthouse` runs
 * it: the real lighthouse-routes.mjs over the real Nx project graph, between
 * two real commits. Each scenario commits one edit onto a one-commit git copy
 * of this working tree, so what Nx reports affected — and so which routes are
 * selected — is decided by the graph that ships, not by a fixture.
 */

const workspace = path.resolve(import.meta.dirname, "../..");
// The shell's route contract, in its order, as the CLI selects from it.
const allRoutes = siteRoutes().map(({ path: route }) => route);
const routesOutput = z.array(z.string());
const workspacePath = z
  .string()
  .min(1)
  .refine((file) => !path.isAbsolute(file) && !file.split("/").includes(".."));
const identity = {
  GIT_AUTHOR_NAME: "Lighthouse routes fixture",
  GIT_AUTHOR_EMAIL: "lighthouse-routes@example.test",
  GIT_COMMITTER_NAME: "Lighthouse routes fixture",
  GIT_COMMITTER_EMAIL: "lighthouse-routes@example.test",
};

let copy: string;

/** What the CLI and the Nx it runs read, with Nx's state kept inside the copy. */
function copyEnvironment() {
  return childEnvironment({
    optional: nxVariables,
    set: {
      NX_DAEMON: "false",
      NX_NO_CLOUD: "true",
      NX_CACHE_DIRECTORY: path.join(copy, ".nx-cache"),
    },
  });
}

function git(args: string[]) {
  return execFileSync("git", args, {
    cwd: copy,
    env: childEnvironment({ set: identity }),
    encoding: "utf8",
    stdio: "pipe",
  });
}

beforeAll(() => {
  copy = mkdtempSync(path.join(tmpdir(), "lighthouse-routes-"));
  // The working tree as git sees it, uncommitted edits included, so the
  // selection under test is the one on disk.
  const files = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    // git reads its configuration from HOME and finds itself on PATH.
    { cwd: workspace, encoding: "utf8", env: childEnvironment() },
  )
    .split("\0")
    .filter((file) => file !== "")
    .map((file) => workspacePath.parse(file))
    .filter((file) => existsSync(path.join(workspace, file)));
  execFileSync(
    "bash",
    ["-c", 'tar --null -T - -cf - | tar -xf - -C "$1"', "copy", copy],
    {
      cwd: workspace,
      input: `${files.join("\0")}\0`,
      // bash finds tar on PATH and reads nothing else.
      env: childEnvironment({ required: ["PATH"] }),
    },
  );
  // The installed dependencies are linked rather than copied: they are the
  // same install the gate runs from here.
  for (const tree of execFileSync(
    "bash",
    ["-c", "shopt -s nullglob; printf '%s\\n' node_modules */*/node_modules"],
    {
      cwd: workspace,
      encoding: "utf8",
      // A bash builtin and a glob: bash needs only PATH.
      env: childEnvironment({ required: ["PATH"] }),
    },
  )
    .split("\n")
    .filter((tree) => tree !== ""))
    symlinkSync(
      path.join(workspace, workspacePath.parse(tree)),
      path.join(copy, tree),
    );
  git(["init", "-q", "-b", "base"]);
  git(["add", "-A"]);
  git(["commit", "-q", "--no-verify", "-m", "base"]);
});

afterAll(() => {
  if (copy) rmSync(copy, { recursive: true, force: true });
});

/**
 * The routes the real CLI selects for one commit editing `file`: appending
 * `edit` when it is a line, or rewriting the file through it.
 */
function selectedFor(file: string, edit: string | ((text: string) => string)) {
  git(["checkout", "-q", "-B", `change-${path.basename(file)}`, "base"]);
  const target = path.join(copy, file);
  if (typeof edit === "string") appendFileSync(target, edit);
  else writeFileSync(target, edit(readFileSync(target, "utf8")));
  git(["commit", "-q", "--no-verify", "-am", `touch ${file}`]);
  const result = spawnSync(
    process.execPath,
    [
      "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
      path.join(copy, "scripts/perf/lighthouse-routes.mjs"),
      "--base",
      "base",
      "--head",
      "HEAD",
    ],
    {
      cwd: copy,
      encoding: "utf8",
      env: copyEnvironment(),
    },
  );
  expect(result.status, result.stderr).toBe(0);
  return routesOutput.parse(JSON.parse(result.stdout));
}

describe("lighthouse route selection", () => {
  it("selects only the route whose remote a change touches", () => {
    expect(selectedFor("apps/bio/src/bio-hero.tsx", "// edit\n")).toEqual([
      "/bio",
    ]);
  });

  it("selects Home for a change to one of the panes Home composes", () => {
    expect(selectedFor("apps/home-cards/src/page.tsx", "// edit\n")).toEqual([
      "/",
    ]);
  });

  it("selects only the routes depending on a library a change touches", () => {
    expect(
      selectedFor("libs/data-access-research/src/data.ts", "// edit\n"),
    ).toEqual(["/research"]);
  });

  it("selects every route for a shared library every route renders through", () => {
    expect(
      selectedFor("libs/design-system/src/theme.css", "/* edit */\n"),
    ).toEqual(allRoutes);
  });

  it("selects every route for a change to the host composing them", () => {
    expect(selectedFor("apps/shell/src/routes.json", "\n")).toEqual(allRoutes);
  });

  it("selects every route for a library only the host builds through", () => {
    expect(selectedFor("libs/layout/src/site-layout.tsx", "// edit\n")).toEqual(
      allRoutes,
    );
  });

  it("selects every route for the shared build configuration outside the host", () => {
    expect(
      selectedFor("tsconfig.base.json", (text) =>
        text.replace('"target": "ES2022"', '"target": "ES2023"'),
      ),
    ).toEqual(allRoutes);
  });

  it("selects no route for a change to the host's tests alone, which builds nothing", () => {
    expect(
      selectedFor("apps/shell/e2e/colour-contrast.spec.ts", "// edit\n"),
    ).toEqual([]);
  });

  it("selects no route for a change no route depends on", () => {
    expect(selectedFor("README.md", "\nedit\n")).toEqual([]);
  });

  it("selects every route without a range, as the base branch measures", () => {
    const result = spawnSync(
      process.execPath,
      [
        "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
        path.join(copy, "scripts/perf/lighthouse-routes.mjs"),
      ],
      { cwd: copy, encoding: "utf8", env: copyEnvironment() },
    );
    expect(result.status, result.stderr).toBe(0);
    expect(routesOutput.parse(JSON.parse(result.stdout))).toEqual(allRoutes);
  });

  it("refuses a range naming no commit, with the next step", () => {
    const result = spawnSync(
      process.execPath,
      [
        "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
        path.join(copy, "scripts/perf/lighthouse-routes.mjs"),
        "--base",
        "no-such-commit",
        "--head",
        "HEAD",
      ],
      { cwd: copy, encoding: "utf8", env: copyEnvironment() },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "pass --base and --head as commits this clone has",
    );
  });
});
