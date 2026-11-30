import { readFileSync } from "node:fs";
import process from "node:process";
import { report } from "@onebudgetspec/sdk";
import {
  budgetResultsSchema,
  categories,
  presets,
  routeLabel,
  scoreDetailSchema,
} from "./lighthouse-results.mjs";

// llmlint: ignore-file[changed_behavior_has_e2e] This Node CLI has no browser interface: it reads the result file lighthouse-scores.mjs writes and reports one figure to onebudgetspec, or prints the labels of the routes that file did not measure. lighthouse-budget.spec.ts drives it, and the registered budgets that run it, as real subprocesses over result files.

/**
 * The Lighthouse budgets' measurements, read from the result file
 * `tooling-perf:lighthouse` writes:
 *
 * - `score <file> <route> <preset> <category>` reports that route's median
 *   category score in that preset, with every sample as the detail;
 * - `exclusions <file>` prints an `--exclude-label` for each route the range
 *   did not reach, so `onebudgetspec check` skips its budgets rather than
 *   judging a route that was never measured.
 */

// Each failure names its own repair: a result file is rewritten by measuring
// again, while a bad argument or route is a budget row in budgets.yaml to fix.
const remeasure =
  "run bun x nx run tooling-perf:lighthouse to write the results, then rerun just budgets";
const fixRow = "correct the budget's command in scripts/perf/budgets.yaml";

function readResults(file) {
  try {
    return budgetResultsSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch (error) {
    throw new Error(
      `${file} is missing or invalid: ${error.message}; ${remeasure}`,
    );
  }
}

function emit(value, detail, line) {
  // Outside an onebudgetspec check there is no result file to write, so the
  // figure is printed instead, on the one line a person reads.
  if (!report(value, detail)) process.stdout.write(`${line}\n`);
}

function main() {
  const [command, file, ...rest] = process.argv.slice(2);
  if (command === "score" && file && rest.length === 3) {
    const [route, preset, category] = rest;
    if (!presets.includes(preset))
      throw new Error(`preset must be one of ${presets.join(", ")}; ${fixRow}`);
    if (!categories.includes(category))
      throw new Error(
        `category must be one of ${categories.join(", ")}; ${fixRow}`,
      );
    const results = readResults(file);
    const measured = results.routes[route];
    if (!measured)
      throw new Error(
        `${file} holds no measurement of ${route}; ${results.unmeasuredRoutes.includes(route) ? `the range did not reach it, so check with the labels lighthouse-budget.mjs exclusions prints` : `it is not a shell route; ${fixRow}`}`,
      );
    const { median, samples } = measured[preset];
    emit(
      median[category],
      JSON.stringify(
        scoreDetailSchema.parse({
          route,
          preset,
          category,
          median: median[category],
          samples: samples.map((sample) => sample[category]),
        }),
      ),
      `${route} ${preset} ${category} ${median[category]} (median of ${samples.length})`,
    );
    return;
  }
  if (command === "exclusions" && file && rest.length === 0) {
    const results = readResults(file);
    const labels = results.unmeasuredRoutes.map(
      (route) => `--exclude-label ${routeLabel(route)}`,
    );
    process.stdout.write(labels.length ? `${labels.join(" ")}\n` : "");
    return;
  }
  throw new Error(
    `expected score <file> <route> <preset> <category>, or exclusions <file>; ${fixRow}`,
  );
}

try {
  main();
} catch (error) {
  process.stderr.write(`lighthouse budget failed: ${error.message}\n`);
  process.exitCode = 1;
}
