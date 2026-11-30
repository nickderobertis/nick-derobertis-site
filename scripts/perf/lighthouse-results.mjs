import { z } from "zod";
import { siteRoutes } from "./lighthouse-routes.mjs";

/**
 * The result file tooling-perf:lighthouse writes and its budgets read: each
 * measured route's four Lighthouse category scores, out of 100, in the mobile
 * and desktop presets, as the median of every run with each run's scores kept
 * beside it, plus the routes the range did not reach and the measuring
 * command's wall time, recorded for the reader and held by no budget.
 *
 * `resultsSchema` accepts any measurement the command writes, including a
 * probe of one route at one preset in one run; `budgetResultsSchema` is what a
 * budget or floor reads, and demands at least `minimumRuns` runs in every
 * preset of each measured route, since a single run's score varies too much
 * to judge.
 */

export const categories = [
  "performance",
  "accessibility",
  "best-practices",
  "seo",
];
export const presets = ["mobile", "desktop"];
export const minimumRuns = 3;

// Each unmeasured route becomes an `--exclude-label` argument and each
// measured one a budget lookup, so only the shell's own route paths are
// accepted for either.
export const shellRoute = z.enum(siteRoutes().map(({ path: route }) => route));

/** The label every budget of one route carries, so its exclusion skips them. */
export function routeLabel(route) {
  return `lighthouse-route-${route === "/" ? "home" : route.replace(/^\//, "")}`;
}

const score = z.number().int().min(0).max(100);
const scores = z.object(Object.fromEntries(categories.map((c) => [c, score])));
const presetResult = z.object({ median: scores, samples: z.array(scores) });
export const resultsSchema = z
  .object({
    // 2: a probe may hold fewer than minimumRuns runs and one preset, which
    // budgetResultsSchema refuses; version 1 held neither.
    schemaVersion: z.literal(2),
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
    runs: z.number().int().positive(),
    scope: z.union([
      z.object({ mode: z.literal("all") }),
      z.object({
        mode: z.literal("affected"),
        base: z.string().min(1),
        head: z.string().min(1),
      }),
    ]),
    routes: z.partialRecord(
      shellRoute,
      z
        .object(
          Object.fromEntries(presets.map((p) => [p, presetResult.optional()])),
        )
        .refine((byPreset) => presets.some((p) => byPreset[p]), {
          message: "must hold at least one preset",
        }),
    ),
    unmeasuredRoutes: z.array(shellRoute),
    wallSeconds: z.number().nonnegative(),
  })
  .superRefine((results, context) => {
    // An unmeasured route's budgets are excluded, so a route listed on both
    // sides would have its measured scores go unjudged.
    for (const route of results.unmeasuredRoutes)
      if (route in results.routes)
        context.addIssue({
          code: "custom",
          path: ["unmeasuredRoutes"],
          message: `${route} is both measured and unmeasured; its budgets would be excluded instead of judged`,
        });
    for (const [route, byPreset] of Object.entries(results.routes))
      for (const preset of presets)
        if (
          byPreset[preset] &&
          byPreset[preset].samples.length !== results.runs
        )
          context.addIssue({
            code: "custom",
            message: `${route} ${preset} holds ${byPreset[preset].samples.length} samples, not the ${results.runs} runs it records`,
          });
  });

/**
 * The detail a `score` budget reports beside its figure: the route, preset and
 * category judged, its median and every sample it was taken over.
 */
export const scoreDetailSchema = z.object({
  route: shellRoute,
  preset: z.enum(presets),
  category: z.enum(categories),
  median: score,
  samples: z.array(score).min(1),
});

/** A measurement a budget can judge: enough runs, in every preset. */
export const budgetResultsSchema = resultsSchema.superRefine(
  (results, context) => {
    if (results.runs < minimumRuns)
      context.addIssue({
        code: "custom",
        message: `holds ${results.runs} runs; a budget judges the median of at least ${minimumRuns}`,
      });
    for (const [route, byPreset] of Object.entries(results.routes))
      for (const preset of presets)
        if (!byPreset[preset])
          context.addIssue({
            code: "custom",
            message: `${route} has no ${preset} measurement; a budget judges every preset`,
          });
  },
);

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
