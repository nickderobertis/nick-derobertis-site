import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { themePath, themeTokens, tokenAssignments } from "./design-tokens";

const scratch = mkdtempSync(join(tmpdir(), "design-tokens-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function tree(label: string, files: Record<string, string>) {
  const root = join(scratch, label);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const theme = ":root {\n  --navy: #0f2a3f;\n  --space: 1rem;\n}\n";

// llmlint: ignore-block[tests_mirror_real_usage] The subject is the committed tree: whether any remote's stylesheet assigns a design token. No user-facing interface exposes that, so the spec reads the tree the way the workspace gate does, through the module's exported check, over the real tree and over fixture trees.
describe("design tokens are set once, in the design system", () => {
  test("the theme declares the tokens", () => {
    expect(themeTokens(process.cwd())).toEqual(
      expect.arrayContaining(["--navy", "--step-0", "--radius-md", "--space"]),
    );
  });

  test("no remote's CSS under apps/ assigns a design token", () => {
    expect(tokenAssignments(process.cwd())).toEqual([]);
  });

  test("a remote assigning a token is refused, with its file and line", () => {
    const root = tree("assigns", {
      [themePath]: theme,
      "apps/awards/src/awards.css":
        ".awards-pane {\n  color: var(--navy);\n}\n.award-card {\n  --navy: #12324a;\n}\n",
    });
    expect(tokenAssignments(root)).toEqual([
      { file: "apps/awards/src/awards.css", line: 5, token: "--navy" },
    ]);
  });

  test("reading a token, setting a primitive's own knob, or a commented-out token is admitted", () => {
    const root = tree("reads", {
      [themePath]: theme,
      "apps/courses/src/courses.css":
        ".course-card {\n  --card-surface: var(--navy);\n  padding: var(--space);\n  /* --space: 2rem; */\n  --card-space: 1rem;\n}\n",
      "apps/courses/node_modules/x/x.css": ":root { --navy: red; }",
      "apps/courses/test-results/trace/resources/0a1b.css":
        ":root { --navy: #0f2a3f; }",
    });
    expect(tokenAssignments(root)).toEqual([]);
  });

  test("a theme without a :root rule is reported", () => {
    const root = tree("no-root", { [themePath]: "body { margin: 0; }" });
    expect(() => themeTokens(root)).toThrow(/declares no :root rule/);
  });
});
// llmlint: ignore-end[tests_mirror_real_usage]
