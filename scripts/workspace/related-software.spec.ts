import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

const committed = "libs/data-access-courses/src/related-software.json";

test("just generate-related-software writes the committed slice from the vendored CV data", () => {
  const directory = mkdtempSync(join(tmpdir(), "related-software-recipe-"));
  try {
    const output = join(directory, "related-software.json");
    const run = spawnSync(
      "just",
      ["generate-related-software", "--output", output],
      { encoding: "utf8" },
    );
    expect(run.status, run.stderr).toBe(0);
    // Quiet on success: the slice is the output, not the terminal.
    expect(run.stdout).toBe("");
    expect(
      readFileSync(committed, "utf8"),
      `${committed} no longer matches the vendored CV data; run just generate-related-software and commit the result`,
    ).toBe(readFileSync(output, "utf8"));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("just generate-related-software names its recovery step when it fails", () => {
  const run = spawnSync("just", ["generate-related-software", "--output"], {
    encoding: "utf8",
  });
  expect(run.status).not.toBe(0);
  expect(run.stderr).toContain("--output needs a path");
  expect(run.stderr).toContain("rerun just generate-related-software");
});
