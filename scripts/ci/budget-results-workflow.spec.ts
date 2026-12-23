import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

// CI saves every budget result it measures for the collect-only budget-results
// job, and scripts/ci/budget-results.json lists where each one comes from.
// verify-budget-results.mjs holds the wiring to that list; these specs drive it
// as a real bun subprocess over a copy of the committed configuration, then
// over copies with one fault planted in each, so every way the wiring can
// drift is shown to fail with its repair named.

const workspace = path.resolve(import.meta.dirname, "../..");
const verifier = path.join(workspace, "scripts/ci/verify-budget-results.mjs");
const ci = ".github/workflows/ci.yml";
const perfProject = "scripts/perf/project.json";
const perfBudgets = "scripts/perf/budgets.yaml";
const list = "scripts/ci/budget-results.json";
const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

/** A copy of every committed file the verifier reads. */
function committedWiring() {
  const copy = mkdtempSync(path.join(tmpdir(), "budget-results-wiring."));
  temporaryDirectories.push(copy);
  const tracked = execFileSync(
    "git",
    [
      "ls-files",
      "nx.json",
      list,
      ".github/workflows",
      ":(glob)**/project.json",
      ":(glob)**/budgets.yaml",
    ],
    { cwd: workspace, encoding: "utf8" },
  )
    .split("\n")
    .filter(Boolean);
  for (const file of [...new Set([...tracked, list])]) {
    mkdirSync(path.dirname(path.join(copy, file)), { recursive: true });
    cpSync(path.join(workspace, file), path.join(copy, file));
  }
  return copy;
}

/** Replaces one exact passage of a copied file, failing if it is absent. */
function plant(copy: string, file: string, from: string, to: string) {
  const target = path.join(copy, file);
  const text = readFileSync(target, "utf8");
  expect(text).toContain(from);
  writeFileSync(target, text.replace(from, to));
}

function verify(copy: string) {
  return spawnSync("bun", [verifier, copy], { encoding: "utf8" });
}

function expectRefused(copy: string, message: string) {
  const result = verify(copy);
  expect(result.stderr).toContain(message);
  expect(result.stderr).toContain(
    `verify-budget-results: align the wiring with ${list}, then rerun just check`,
  );
  expect(result.status).toBe(1);
}

const upload = `      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: budget-check-results-check
          path: dist/budget-results/
`;

describe("the committed budget-results wiring", () => {
  it("passes silently on the committed tree", () => {
    const result = verify(committedWiring());
    expect(result.stderr).toBe("");
    expect(result.stdout).toBe("");
    expect(result.status).toBe(0);
  });
});

describe("a planted wiring fault fails the check", () => {
  it("refuses a root that is not a workspace", () => {
    const empty = mkdtempSync(path.join(tmpdir(), "budget-results-empty."));
    temporaryDirectories.push(empty);
    const result = verify(empty);
    expect(result.stderr).toContain(
      "verify-budget-results: expected at most one argument naming a workspace root that holds nx.json",
    );
    expect(result.status).toBe(2);
  });

  it("refuses a budgets file the list does not name", () => {
    const copy = committedWiring();
    mkdirSync(path.join(copy, "apps/bio"), { recursive: true });
    writeFileSync(
      path.join(copy, "apps/bio/budgets.yaml"),
      "schema_version: 1\nbudgets: []\n",
    );
    expectRefused(
      copy,
      `apps/bio/budgets.yaml is a budgets file ${list} does not list`,
    );
  });

  it("refuses a budget the list does not name", () => {
    const copy = committedWiring();
    plant(
      copy,
      perfBudgets,
      "budgets:\n",
      "budgets:\n  - id: planted-bytes\n    measure: reported\n    command: [node, x.mjs]\n    unit: bytes\n    direction: max\n    threshold: 1\n",
    );
    expectRefused(
      copy,
      `budget planted-bytes in ${perfBudgets} is missing from ${list}`,
    );
  });

  it("refuses a listed budget its file no longer holds", () => {
    const copy = committedWiring();
    plant(
      copy,
      perfBudgets,
      "- id: route-image-transfer-bytes",
      "- id: route-image-bytes-renamed",
    );
    expectRefused(
      copy,
      `${list} lists budget route-image-transfer-bytes, which ${perfBudgets} does not hold`,
    );
  });

  it("refuses a measuring command that no longer saves its report", () => {
    const copy = committedWiring();
    plant(
      copy,
      perfProject,
      " --save-results dist/budget-results/tooling-perf.json",
      "",
    );
    expectRefused(
      copy,
      "tooling-perf:budgets does not save its report to dist/budget-results/tooling-perf.json",
    );
  });

  it("refuses a cached target whose outputs do not name its report", () => {
    const copy = committedWiring();
    plant(
      copy,
      perfProject,
      '"outputs": ["{workspaceRoot}/dist/budget-results/tooling-perf.json"],',
      '"outputs": ["{workspaceRoot}/dist/telemetry/tooling-perf"],',
    );
    expectRefused(
      copy,
      "tooling-perf:budgets is cached but its outputs do not name dist/budget-results/tooling-perf.json",
    );
  });

  it("accepts the same outputs once the target is not cached", () => {
    const copy = committedWiring();
    plant(
      copy,
      perfProject,
      '"outputs": ["{workspaceRoot}/dist/budget-results/tooling-perf.json"],',
      '"cache": false,',
    );
    expect(verify(copy).status).toBe(0);
  });

  it("refuses an Nx target running onebudgetspec check that the list does not name", () => {
    const copy = committedWiring();
    plant(
      copy,
      perfProject,
      '"budgets": {',
      '"budgets-extra": { "executor": "nx:run-commands", "options": { "command": "onebudgetspec check scripts/perf/budgets.yaml" } },\n    "budgets": {',
    );
    expectRefused(
      copy,
      "tooling-perf:budgets-extra runs onebudgetspec check but",
    );
  });

  it("refuses a measuring project the check's own target does not take as an input", () => {
    const copy = committedWiring();
    plant(
      copy,
      "scripts/ci/project.json",
      '"{workspaceRoot}/scripts/perf/project.json"',
      '"{workspaceRoot}/scripts/perf/package.json"',
    );
    expectRefused(
      copy,
      "the test target in scripts/ci/project.json does not take {workspaceRoot}/scripts/perf/project.json as an input",
    );
  });

  it("refuses a measuring job that does not upload its report", () => {
    const copy = committedWiring();
    plant(copy, ci, upload, "");
    expectRefused(
      copy,
      "job check in .github/workflows/ci.yml does not upload dist/budget-results/tooling-perf.json as budget-check-results-check",
    );
  });

  it("refuses an upload skipped after a failed check", () => {
    const copy = committedWiring();
    plant(copy, ci, upload, upload.replace("if: always()", "if: success()"));
    expectRefused(
      copy,
      "the budget-check-results-check upload in .github/workflows/ci.yml is skipped after a failed check",
    );
  });

  it("refuses an upload that leaves out the report", () => {
    const copy = committedWiring();
    plant(
      copy,
      ci,
      upload,
      upload.replace("dist/budget-results/", "dist/telemetry/"),
    );
    expectRefused(
      copy,
      "the budget-check-results-check upload in .github/workflows/ci.yml does not include dist/budget-results/tooling-perf.json",
    );
  });

  it("refuses a collector skipped after a failed check", () => {
    const copy = committedWiring();
    plant(
      copy,
      ci,
      "    needs: [check]\n    if: always()\n",
      "    needs: [check]\n",
    );
    expectRefused(
      copy,
      "budget-results in .github/workflows/ci.yml does not run after a failed check",
    );
  });

  it("refuses a collector that does not wait for the measuring job", () => {
    const copy = committedWiring();
    plant(copy, ci, "    needs: [check]\n", "    needs: [llmlint]\n");
    expectRefused(
      copy,
      "budget-results in .github/workflows/ci.yml does not need check",
    );
  });

  it("refuses a collector holding a wider grant", () => {
    const copy = committedWiring();
    plant(
      copy,
      ci,
      "      contents: read\n      actions: read\n",
      "      contents: write\n      actions: read\n",
    );
    expectRefused(
      copy,
      "budget-results in .github/workflows/ci.yml must hold exactly contents: read, actions: read and pull-requests: write",
    );
  });

  it("refuses a collector that is not collect-only", () => {
    const copy = committedWiring();
    plant(copy, ci, "collect-only: true", "collect-only: false");
    expectRefused(
      copy,
      "budget-results in .github/workflows/ci.yml must set collect-only: true",
    );
  });

  it("refuses a collector that runs a command", () => {
    const copy = committedWiring();
    plant(
      copy,
      ci,
      "      - uses: nickderobertis/onebudgetspec-github-action@",
      "      - run: just budgets\n      - uses: nickderobertis/onebudgetspec-github-action@",
    );
    expectRefused(
      copy,
      "budget-results in .github/workflows/ci.yml runs a command",
    );
  });

  it("refuses a collector that does not read every upload", () => {
    const copy = committedWiring();
    plant(
      copy,
      ci,
      "saved-results-artifacts: budget-check-results-*",
      "saved-results-artifacts: budget-check-results-build",
    );
    expectRefused(
      copy,
      "budget-results in .github/workflows/ci.yml does not read the budget-check-results-check upload",
    );
  });

  it("refuses a collector group two pushes share", () => {
    const copy = committedWiring();
    plant(
      copy,
      ci,
      `group: budget-report-\${{ github.event.pull_request.number || github.sha }}`,
      `group: budget-report-\${{ github.event.pull_request.number || github.ref }}`,
    );
    expectRefused(
      copy,
      "budget-results in .github/workflows/ci.yml concurrency group",
    );
  });

  it("refuses a workflow group two pushes share", () => {
    const copy = committedWiring();
    plant(
      copy,
      ci,
      "permissions:\n  contents: read\njobs:\n",
      `permissions:\n  contents: read\nconcurrency:\n  group: ci-\${{ github.ref }}\n  cancel-in-progress: true\njobs:\n`,
    );
    const result = verify(copy);
    expect(result.stderr).toContain(
      `.github/workflows/ci.yml concurrency group "ci-\${{ github.ref }}" can be shared by two pushes`,
    );
    expect(result.stderr).toContain(
      ".github/workflows/ci.yml concurrency sets cancel-in-progress true",
    );
    expect(result.status).toBe(1);
  });

  it("refuses a workflow that skips pushes to the base branch", () => {
    const copy = committedWiring();
    plant(copy, ci, "branches: [master]", "branches: [release]");
    expectRefused(
      copy,
      ".github/workflows/ci.yml does not run on push to master",
    );
  });

  it("refuses a pull request filter that skips some changes", () => {
    const copy = committedWiring();
    plant(
      copy,
      ci,
      "  pull_request:\n",
      "  pull_request:\n    paths: [apps/**]\n",
    );
    expectRefused(
      copy,
      ".github/workflows/ci.yml filters pull_request by paths",
    );
  });

  it("refuses a job that waits for the collector", () => {
    const copy = committedWiring();
    plant(
      copy,
      ci,
      "  llmlint:\n    runs-on: ubuntu-latest\n",
      "  llmlint:\n    needs: [budget-results]\n    runs-on: ubuntu-latest\n",
    );
    expectRefused(
      copy,
      "llmlint in .github/workflows/ci.yml waits for budget-results",
    );
  });
});
