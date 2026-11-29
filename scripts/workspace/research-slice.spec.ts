import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

const committed = "libs/data-access-research/src/research-slice.json";

test("just generate-research-slice writes the committed slice from the vendored CV data", () => {
  const directory = mkdtempSync(join(tmpdir(), "research-slice-recipe-"));
  try {
    const output = join(directory, "research-slice.json");
    const run = spawnSync(
      "just",
      ["generate-research-slice", "--output", output],
      { encoding: "utf8" },
    );
    expect(run.status, run.stderr).toBe(0);
    // Quiet on success: the slice is the output, not the terminal.
    expect(run.stdout).toBe("");
    // Compared as data rather than bytes: the repository's formatter lays the
    // committed file out its own way, and the drift that matters is in what it
    // says.
    expect(
      JSON.parse(readFileSync(committed, "utf8")),
      `${committed} no longer matches the vendored CV data; run just generate-research-slice and commit the result`,
    ).toEqual(JSON.parse(readFileSync(output, "utf8")));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("just generate-research-slice names its recovery step when it fails", () => {
  const run = spawnSync("just", ["generate-research-slice", "--output"], {
    encoding: "utf8",
  });
  expect(run.status).not.toBe(0);
  expect(run.stderr).toContain("--output needs a path");
  expect(run.stderr).toContain("rerun just generate-research-slice");
});
