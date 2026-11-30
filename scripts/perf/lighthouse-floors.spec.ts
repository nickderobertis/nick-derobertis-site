import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { childEnvironment, nxVariables } from "./child-environment.mjs";
import {
  basisSchema,
  expectedFloors,
  floorDrift,
  registeredFloors,
} from "./lighthouse-floors.mjs";
import { categories, presets } from "./lighthouse-results.mjs";
import { siteRoutes } from "./lighthouse-routes.mjs";

/**
 * The Lighthouse rows of budgets.yaml against their one derivation: every
 * route of the shell's route contract, every preset and every category
 * lighthouse-results.mjs names, each floor derived from lighthouse-floors.json.
 * The registered rows are read back by the pinned onebudgetspec, so a missing,
 * extra or drifted row fails here, naming it.
 */

const workspace = path.resolve(import.meta.dirname, "../..");
const perf = path.join(workspace, "scripts/perf");
const listReport = z.object({ budgets: z.array(z.unknown()) });
const routes = siteRoutes().map(({ path: route }) => route);

/** The rows onebudgetspec registers from a budgets file. */
function registered(file: string) {
  const result = spawnSync(
    "bun",
    ["x", "onebudgetspec", "list", file, "--json"],
    {
      cwd: workspace,
      encoding: "utf8",
      env: childEnvironment({ optional: nxVariables }),
    },
  );
  expect(result.status, result.stderr).toBe(0);
  return registeredFloors(listReport.parse(JSON.parse(result.stdout)).budgets);
}

/** A scratch copy of the basis, with `edit` applied to lighthouse-floors.json. */
function basisWith(edit: (basis: z.infer<typeof basisSchema>) => void) {
  const directory = mkdtempSync(path.join(tmpdir(), "lighthouse-floors-"));
  for (const file of ["lighthouse-floors.json", "lighthouse-floors-basis.json"])
    copyFileSync(path.join(perf, file), path.join(directory, file));
  const file = path.join(directory, "lighthouse-floors.json");
  const basis = basisSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  edit(basis);
  writeFileSync(file, JSON.stringify(basis));
  return directory;
}

describe("lighthouse floors", () => {
  const rows = registered("scripts/perf/budgets.yaml");

  it("registers exactly the floor the basis derives for every route, preset and category", () => {
    const expected = expectedFloors(routes);

    expect(expected).toHaveLength(
      routes.length * presets.length * categories.length,
    );
    expect(floorDrift(expected, rows)).toEqual([]);
  });

  it("names a route, preset and category no budget holds", () => {
    const missing = rows.filter(
      (row) =>
        !(
          row.route === "/bio" &&
          row.preset === "desktop" &&
          row.category === "seo"
        ),
    );

    expect(floorDrift(expectedFloors(routes), missing)).toEqual([
      expect.stringMatching(/^no budget holds \/bio desktop seo; register one/),
    ]);
  });

  it("names a route the contract gains before the basis calibrates it", () => {
    expect(() => expectedFloors([...routes, "/talks"])).toThrow(
      "the contended calibration holds no /talks mobile performance median",
    );
  });

  it("names a registered floor that drifts from the basis", () => {
    const cell = {
      route: "/software",
      preset: "mobile",
      category: "performance",
    };
    const matches = (row: typeof cell) =>
      row.route === cell.route &&
      row.preset === cell.preset &&
      row.category === cell.category;
    const rederived = expectedFloors(
      routes,
      basisWith((basis) => {
        basis.headroom.performance = 5;
      }),
    );
    const registeredRow = rows.find(matches);
    const derived = rederived.find(matches);
    if (!registeredRow || !derived)
      throw new Error(
        "budgets.yaml registers no /software mobile performance floor",
      );

    const drifted = floorDrift(rederived, rows);

    expect(derived.floor).not.toBe(registeredRow.threshold);
    expect(drifted).toHaveLength(routes.length * presets.length);
    expect(drifted).toContain(
      `${registeredRow.id} holds /software mobile performance at ${registeredRow.threshold}, but lighthouse-floors.json derives ${derived.floor}`,
    );
  });

  it("names a row for no shell route, a repeated row, and a row missing its route label", () => {
    const [first] = rows;
    if (!first) throw new Error("budgets.yaml registers no Lighthouse floor");
    const problems = floorDrift(expectedFloors(routes), [
      ...rows.map((row) => (row === first ? { ...row, labels: [] } : row)),
      { ...first, id: "lighthouse-home-twice" },
      { ...first, id: "lighthouse-talks", route: "/talks" },
    ]);

    expect(problems).toEqual([
      `lighthouse-home-twice repeats the budget of / mobile performance, which ${first.id} holds`,
      `${first.id} lacks the label lighthouse-route-home, so an unmeasured / would still be judged`,
      "lighthouse-talks holds /talks mobile performance, which is not a shell route, preset and category lighthouse-floors.json derives",
    ]);
  });
});
