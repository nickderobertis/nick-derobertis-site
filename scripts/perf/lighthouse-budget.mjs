import { readFileSync } from "node:fs";
import process from "node:process";
import { report } from "@onebudgetspec/sdk";
import { categories, presets, resultsSchema } from "./lighthouse-results.mjs";

// llmlint: ignore-file[changed_behavior_has_e2e] This Node CLI has no browser interface: it reads the result file lighthouse-scores.mjs writes and reports one figure to onebudgetspec, or prints the labels of the routes that file did not measure. lighthouse-budget.spec.ts drives it, and the registered budgets that run it, as real subprocesses over result files.

/**
 * The Lighthouse budgets' measurements, read from the result file
 * `tooling-perf:lighthouse` writes:
 *
 * - `score <file> <route> <preset> <category>` reports that route's median
 *   category score in that preset, with every sample as the detail;
 * - `wall <file>` reports the measuring command's own wall time in seconds;
 * - `exclusions <file>` prints an `--exclude-label` for each route the range
 *   did not reach, so `onebudgetspec check` skips its budgets rather than
 *   judging a route that was never measured.
 */

/** The label every budget of one route carries. */
export function routeLabel(route) {
  return `lighthouse-route-${route === "/" ? "home" : route.replace(/^\//, "")}`;
}

function readResults(file) {
  try {
    return resultsSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch (error) {
    throw new Error(`${file} is missing or invalid: ${error.message}`);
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
      throw new Error(`preset must be one of ${presets.join(", ")}`);
    if (!categories.includes(category))
      throw new Error(`category must be one of ${categories.join(", ")}`);
    const results = readResults(file);
    const measured = results.routes[route];
    if (!measured)
      throw new Error(
        `${file} holds no measurement of ${route}; ${results.unmeasuredRoutes.includes(route) ? `the range did not reach it, so check with the labels lighthouse-budget.mjs exclusions prints` : "it is not a shell route"}`,
      );
    const { median, samples } = measured[preset];
    emit(
      median[category],
      JSON.stringify({
        route,
        preset,
        category,
        median: median[category],
        samples: samples.map((sample) => sample[category]),
      }),
      `${route} ${preset} ${category} ${median[category]} (median of ${samples.length})`,
    );
    return;
  }
  if (command === "wall" && file && rest.length === 0) {
    const results = readResults(file);
    emit(
      results.wallSeconds,
      JSON.stringify({
        measuredRoutes: Object.keys(results.routes),
        runs: results.runs,
      }),
      `${results.wallSeconds}s measuring ${Object.keys(results.routes).length} routes`,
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
    "expected score <file> <route> <preset> <category>, wall <file>, or exclusions <file>",
  );
}

try {
  main();
} catch (error) {
  process.stderr.write(
    `lighthouse budget failed: ${error.message}; run bun x nx run tooling-perf:lighthouse to write the results, then rerun just budgets\n`,
  );
  process.exitCode = 1;
}
