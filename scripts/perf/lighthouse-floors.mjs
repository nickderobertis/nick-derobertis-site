import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import {
  budgetResultsSchema,
  categories,
  presets,
  routeLabel,
} from "./lighthouse-results.mjs";

// llmlint: ignore-file[changed_behavior_has_e2e] This module has no browser interface: it derives each Lighthouse floor from the committed calibration in lighthouse-floors.json and compares it with the rows budgets.yaml registers. lighthouse-floors.spec.ts drives it over the registered budgets as onebudgetspec lists them.

/**
 * The one derivation of the Lighthouse floors: for every route the shell's
 * route contract names, every preset and every category, the lower of the
 * calibrations' medians less that category's headroom, all read from
 * lighthouse-floors.json. budgets.yaml registers one row per floor; `floorDrift`
 * names every floor without a row, every row without a floor, and every row
 * whose threshold or route label differs from what is derived here.
 */

const perfDirectory = import.meta.dirname;
const scoreSet = z.object(
  Object.fromEntries(
    categories.map((c) => [c, z.number().int().min(0).max(100)]),
  ),
);
const mediansSchema = z.record(
  z.string(),
  z.object(Object.fromEntries(presets.map((p) => [p, scoreSet]))),
);
/** lighthouse-floors.json: the headroom and calibrations every floor derives from. */
export const basisSchema = z.object({
  schemaVersion: z.literal(1),
  rule: z.string().min(1),
  headroom: z.object(
    Object.fromEntries(
      categories.map((c) => [c, z.number().int().min(0).max(100)]),
    ),
  ),
  headroomBasis: z.object(
    Object.fromEntries(categories.map((c) => [c, z.string().min(1)])),
  ),
  calibrations: z
    .array(
      z.union([
        z.object({
          name: z.string().min(1),
          host: z.string().min(1),
          results: z.string().regex(/^[a-z0-9-]+\.json$/),
        }),
        z.object({
          name: z.string().min(1),
          host: z.string().min(1),
          medians: mediansSchema,
        }),
      ]),
    )
    .min(1),
});

/** Each calibration's medians, from its own result file or inline. */
function calibrationMedians(calibration, directory) {
  if ("medians" in calibration) return calibration.medians;
  const results = budgetResultsSchema.parse(
    JSON.parse(readFileSync(path.join(directory, calibration.results), "utf8")),
  );
  return Object.fromEntries(
    Object.entries(results.routes).map(([route, byPreset]) => [
      route,
      Object.fromEntries(presets.map((p) => [p, byPreset[p].median])),
    ]),
  );
}

/**
 * The floor of every route, preset and category, as the basis derives it.
 *
 * @param {readonly string[]} routes
 * @param {string} [directory]
 */
export function expectedFloors(routes, directory = perfDirectory) {
  const basis = basisSchema.parse(
    JSON.parse(
      readFileSync(path.join(directory, "lighthouse-floors.json"), "utf8"),
    ),
  );
  const calibrations = basis.calibrations.map((calibration) => ({
    name: calibration.name,
    medians: calibrationMedians(calibration, directory),
  }));
  return routes.flatMap((route) =>
    presets.flatMap((preset) =>
      categories.map((category) => {
        const scores = calibrations.map(({ name, medians }) => {
          const value = medians[route]?.[preset]?.[category];
          if (value === undefined)
            throw new Error(
              `the ${name} calibration holds no ${route} ${preset} ${category} median; recalibrate it in lighthouse-floors.json`,
            );
          return value;
        });
        return {
          route,
          preset,
          category,
          floor: Math.min(...scores) - basis.headroom[category],
        };
      }),
    ),
  );
}

const registeredSchema = z.array(
  z.object({
    id: z.string(),
    labels: z.array(z.string()),
    threshold: z.number(),
    command: z.array(z.string()),
  }),
);

/**
 * The Lighthouse score rows of a budget list, as `onebudgetspec list --json`
 * reports them: each row's `score <file> <route> <preset> <category>`.
 */
export function registeredFloors(budgets) {
  return registeredSchema
    .parse(budgets)
    .flatMap(({ id, labels, command, threshold }) => {
      const at = command.indexOf("lighthouse-budget.mjs");
      if (at === -1 || command[at + 1] !== "score") return [];
      const [route, preset, category] = z
        .tuple([z.string(), z.string(), z.string()])
        .parse(command.slice(at + 3, at + 6));
      return [{ id, labels, route, preset, category, threshold }];
    });
}

/** Every disagreement between the derived floors and the registered rows. */
export function floorDrift(expected, registered) {
  const key = ({ route, preset, category }) => `${route} ${preset} ${category}`;
  const problems = [];
  const rows = new Map();
  for (const row of registered) {
    const cell = key(row);
    if (rows.has(cell))
      problems.push(
        `${row.id} repeats the budget of ${cell}, which ${rows.get(cell).id} holds`,
      );
    else rows.set(cell, row);
  }
  const derived = new Set(expected.map(key));
  for (const floor of expected) {
    const row = rows.get(key(floor));
    if (!row) {
      problems.push(
        `no budget holds ${key(floor)}; register one with threshold ${floor.floor}`,
      );
      continue;
    }
    if (row.threshold !== floor.floor)
      problems.push(
        `${row.id} holds ${key(floor)} at ${row.threshold}, but lighthouse-floors.json derives ${floor.floor}`,
      );
    if (!row.labels.includes(routeLabel(floor.route)))
      problems.push(
        `${row.id} lacks the label ${routeLabel(floor.route)}, so an unmeasured ${floor.route} would still be judged`,
      );
  }
  for (const row of registered)
    if (!derived.has(key(row)))
      problems.push(
        `${row.id} holds ${key(row)}, which is not a shell route, preset and category lighthouse-floors.json derives`,
      );
  return problems;
}
