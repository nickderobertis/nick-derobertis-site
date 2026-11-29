import { createHash } from "node:crypto";
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const vendor = join(import.meta.dirname, "..", "vendor");

/** `vendor/codegen.lock.json`: the package, version and per-file digests. */
const lockSchema = z.object({
  package: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  source: z.string().min(1),
  sha256: z.record(z.string(), z.string().regex(/^[0-9a-f]{64}$/)),
});

const lock = lockSchema.parse(
  JSON.parse(readFileSync(join(vendor, "codegen.lock.json"), "utf8")),
);

/** Every file under `dir`, keyed by its path relative to it, with its SHA-256. */
function digests(dir: string): Record<string, string> {
  return Object.fromEntries(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const path = join(entry.parentPath, entry.name);
        return [
          path.slice(dir.length + 1),
          createHash("sha256").update(readFileSync(path)).digest("hex"),
        ];
      }),
  );
}

/** How `dir` departs from the lock's digests, one line per file. */
function driftProblems(
  expected: Record<string, string>,
  dir: string,
): string[] {
  const actual = digests(dir);
  const files = [
    ...new Set([...Object.keys(expected), ...Object.keys(actual)]),
  ];
  return files.sort().flatMap((file) => {
    if (!(file in actual)) return [`${file}: locked but missing`];
    if (!(file in expected)) return [`${file}: vendored but not locked`];
    return actual[file] === expected[file]
      ? []
      : [`${file}: sha256 ${actual[file]} differs from the lock`];
  });
}

describe("the vendored CV codegen files", () => {
  it("match, file for file, the digests codegen.lock.json records", () => {
    expect(driftProblems(lock.sha256, join(vendor, "codegen"))).toEqual([]);
  });

  it("name an edited, removed or added file", () => {
    const copy = mkdtempSync(join(tmpdir(), "codegen-lock-"));
    try {
      cpSync(join(vendor, "codegen"), copy, { recursive: true });
      writeFileSync(join(copy, "cv.json"), "{}");
      rmSync(join(copy, "index.d.ts"));
      writeFileSync(join(copy, "extra.json"), "{}");
      expect(driftProblems(lock.sha256, copy)).toEqual([
        expect.stringMatching(/^cv\.json: sha256 [0-9a-f]{64} differs/),
        "extra.json: vendored but not locked",
        "index.d.ts: locked but missing",
      ]);
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  });

  it("are the release the README points to through the lock", () => {
    const readme = readFileSync(join(vendor, "README.md"), "utf8");
    expect(readme).toContain("codegen.lock.json");
    expect(readme).toContain(lock.package);
    expect(readme).not.toContain(lock.version);
  });
});
