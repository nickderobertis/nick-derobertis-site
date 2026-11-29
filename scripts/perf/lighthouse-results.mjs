import { z } from "zod";
import { siteRoutes } from "./lighthouse-routes.mjs";

/**
 * The result file tooling-perf:lighthouse writes and its budgets read: each
 * measured route's four Lighthouse category scores, out of 100, in the mobile
 * and desktop presets, as the median of every run with each run's scores kept
 * beside it, plus the routes the range did not reach and the measuring
 * command's wall time, recorded for the reader and held by no budget.
 */

export const categories = [
  "performance",
  "accessibility",
  "best-practices",
  "seo",
];
export const presets = ["mobile", "desktop"];
export const minimumRuns = 3;

// Each unmeasured route becomes an `--exclude-label` argument, so only the
// shell's own route paths are accepted.
const shellRoute = z.enum(siteRoutes().map(({ path: route }) => route));

/** The label every budget of one route carries, so its exclusion skips them. */
export function routeLabel(route) {
  return `lighthouse-route-${route === "/" ? "home" : route.replace(/^\//, "")}`;
}

const score = z.number().int().min(0).max(100);
const scores = z.object(Object.fromEntries(categories.map((c) => [c, score])));
const presetResult = z.object({ median: scores, samples: z.array(scores) });
export const resultsSchema = z
  .object({
    schemaVersion: z.literal(1),
    capturedAt: z.string().datetime(),
    lighthouse: z.string().min(1),
    environment: z.object({
      cpus: z.number().int().positive(),
      memoryGiB: z.number().positive(),
      node: z.string(),
      userAgent: z.string(),
      // Lighthouse's own CPU benchmark, the median over every run; 0 when
      // nothing ran. It is what the performance floors' headroom is read
      // against, since a slower CPU lowers every performance score.
      benchmarkIndex: z.number().nonnegative(),
    }),
    runs: z.number().int().min(minimumRuns),
    scope: z.union([
      z.object({ mode: z.literal("all") }),
      z.object({
        mode: z.literal("affected"),
        base: z.string().min(1),
        head: z.string().min(1),
      }),
    ]),
    routes: z.record(
      z.string(),
      z.object(Object.fromEntries(presets.map((p) => [p, presetResult]))),
    ),
    unmeasuredRoutes: z.array(shellRoute),
    wallSeconds: z.number().nonnegative(),
  })
  .superRefine((results, context) => {
    for (const [route, byPreset] of Object.entries(results.routes))
      for (const preset of presets)
        if (byPreset[preset].samples.length !== results.runs)
          context.addIssue({
            code: "custom",
            message: `${route} ${preset} holds ${byPreset[preset].samples.length} samples, not the ${results.runs} runs it records`,
          });
  });

/** The middle sample, or the mean of the two middle ones. */
export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

/** The four category scores of one Lighthouse result, out of 100. */
export function categoryScores(lhr) {
  return Object.fromEntries(
    categories.map((category) => {
      const value = lhr.categories?.[category]?.score;
      if (typeof value !== "number")
        throw new Error(
          `Lighthouse scored no ${category} for ${lhr.finalDisplayedUrl ?? lhr.requestedUrl}${lhr.runtimeError ? `: ${lhr.runtimeError.message}` : ""}`,
        );
      return [category, Math.round(value * 100)];
    }),
  );
}
