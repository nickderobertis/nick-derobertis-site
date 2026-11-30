import { spawn } from "node:child_process";
import { accessSync, constants, mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { childEnvironment } from "./child-environment.mjs";
import {
  categories,
  categoryScores,
  median,
  minimumRuns,
  presets,
  resultsSchema,
  shellRoute,
} from "./lighthouse-results.mjs";
import {
  rangeVariables,
  routesToMeasure,
  siteRoutes,
} from "./lighthouse-routes.mjs";

// llmlint: ignore-file[changed_behavior_has_e2e] Only the standalone render path is waived: Lighthouse measures what visitors load, which is the host-composed routes alone. lighthouse-scores.browser.spec.ts drives this command against the composed artifact in a real browser.

/**
 * The Lighthouse category scores of each selected shell route, in Lighthouse's
 * mobile preset (its default config) and its desktop preset, against the
 * composed production artifact served by scripts/serve/serve-e2e.mjs, the
 * server every browser journey drives. Each figure is the median of `runs`
 * runs; every sample is kept beside it. The file also records the routes the
 * range did not reach, and the command's own wall time for the reader; no
 * budget holds that time, since it is the tool's cost and not the site's.
 *
 * `--route` and `--preset` narrow a probe to one route and one preset, and
 * `--runs` may then be 1; a budget refuses such a file, since it judges only
 * the median of at least `minimumRuns` runs in every preset.
 *
 * `--plan` prints, as JSON, the routes and presets the same arguments and range
 * would measure, and the routes they leave unmeasured, then exits without
 * starting the site or a browser and without writing a result file.
 */

const workspace = path.resolve(import.meta.dirname, "../..");
const serverScript = path.join(workspace, "scripts/serve/serve-e2e.mjs");

const revision = z
  .string()
  .min(1)
  .refine((value) => !value.startsWith("-"), {
    message: "must name a commit, not an option",
  });
const runsArgument = z.coerce.number().int().positive();
const presetArgument = z.enum(presets);

// The fields of Lighthouse's result this command reads, checked before use.
const lighthouseResult = z.object({
  lighthouseVersion: z.string().min(1),
  userAgent: z.string().min(1),
  configSettings: z.object({ formFactor: z.enum(presets) }),
  environment: z.object({ benchmarkIndex: z.number().nonnegative() }),
  categories: z.object(
    Object.fromEntries(
      categories.map((category) => [
        category,
        z.object({ score: z.number().min(0).max(1) }),
      ]),
    ),
  ),
});

/** A path the command writes to: named, and inside the workspace. */
function workspacePath(name, value) {
  if (value.trim() === "") throw new Error(`${name} must name a path`);
  const resolved = path.resolve(value);
  const relative = path.relative(workspace, resolved);
  if (
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  )
    throw new Error(
      `${name} must name a path inside the workspace ${workspace}, not ${resolved}`,
    );
  return resolved;
}

function parseArgs(values) {
  const options = { runs: minimumRuns };
  for (let index = 0; index < values.length; index += 2) {
    const [name, value] = [values[index], values[index + 1]];
    if (name === "--plan") {
      options.plan = true;
      index -= 1;
      continue;
    }
    if (value === undefined) throw new Error(`${name} requires a value`);
    if (name === "--out") options.out = workspacePath(name, value);
    else if (name === "--runs") options.runs = runsArgument.parse(value);
    else if (name === "--raw-dir") options.rawDir = workspacePath(name, value);
    else if (name === "--route") options.route = shellRoute.parse(value);
    else if (name === "--preset") options.preset = presetArgument.parse(value);
    else throw new Error(`unknown argument ${name}`);
  }
  if (!options.out && !options.plan)
    throw new Error("--out names the result file to write");
  // The range comes from the gate's environment, as `just budgets` sets it on
  // the affected tier; without one every route is measured.
  const base = process.env[rangeVariables.base] || undefined;
  const head = process.env[rangeVariables.head] || undefined;
  if (head !== undefined && base === undefined)
    throw new Error(
      `${rangeVariables.head} is set without ${rangeVariables.base}`,
    );
  if (base !== undefined) {
    options.base = revision.parse(base);
    options.head = revision.parse(head ?? "HEAD");
  }
  return options;
}

async function freePort() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

/** The composed artifact, served the way every browser journey serves it. */
async function startSite() {
  const port = await freePort();
  const child = spawn(
    process.execPath,
    ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", serverScript],
    {
      cwd: workspace,
      // The server reads only its port.
      env: childEnvironment({ required: [], set: { PORT: String(port) } }),
      stdio: ["ignore", "ignore", "inherit"],
    },
  );
  const url = `http://127.0.0.1:${port}/nick-derobertis-site/`;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (child.exitCode !== null) break;
    try {
      if ((await fetch(url)).ok) return { url, child };
    } catch {
      // The server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  child.kill("SIGTERM");
  throw new Error(
    `the composed site did not serve at ${url}; build it with just prerender`,
  );
}

/**
 * What one invocation measures: the routes the range reaches, narrowed by
 * `--route`, in every preset unless `--preset` names one, and the shell
 * routes it leaves unmeasured. Without a range, as on the base branch, that is
 * every route in every preset.
 */
function measurementPlan({ base, head, route: only, preset }) {
  const routes = routesToMeasure({ base, head }).filter(
    (route) => only === undefined || route === only,
  );
  return {
    scope:
      base === undefined ? { mode: "all" } : { mode: "affected", base, head },
    routes,
    presets: preset === undefined ? [...presets] : [preset],
    unmeasuredRoutes: siteRoutes()
      .map(({ path: route }) => route)
      .filter((route) => !routes.includes(route)),
  };
}

async function measure({ out, runs, rawDir, ...selection }) {
  const started = process.hrtime.bigint();
  const {
    scope,
    routes,
    presets: measuredPresets,
    unmeasuredRoutes,
  } = measurementPlan(selection);
  const samples = Object.fromEntries(
    routes.map((route) => [
      route,
      Object.fromEntries(measuredPresets.map((preset) => [preset, []])),
    ]),
  );
  let lighthouseVersion = "";
  let userAgent = "";
  const benchmarks = [];
  if (routes.length > 0) {
    const [{ chromium }, chromeLauncher, lighthouseModule] = await Promise.all([
      import("@playwright/test"),
      import("chrome-launcher"),
      import("lighthouse"),
    ]);
    const chromePath = process.env.CHROME_PATH ?? chromium.executablePath();
    try {
      accessSync(chromePath, constants.X_OK);
    } catch {
      throw new Error(
        `Chromium is missing or not executable at ${chromePath}; install it with just bootstrap`,
      );
    }
    const site = await startSite();
    const chrome = await chromeLauncher.launch({
      chromePath,
      chromeFlags: ["--headless", "--no-sandbox"],
      // Chromium reads its profile, cache and temporary paths, and nothing
      // else this process was given.
      envVars: childEnvironment({
        required: ["HOME"],
        optional: [
          "PATH",
          "TMPDIR",
          "XDG_CACHE_HOME",
          "XDG_CONFIG_HOME",
          "LANG",
        ],
      }),
    });
    try {
      // Runs are interleaved, each pass over every route and preset, so drift
      // in the host's load spreads across them rather than landing on one.
      for (let run = 1; run <= runs; run += 1)
        for (const route of routes)
          for (const preset of measuredPresets) {
            const url = new URL(route.replace(/^\//, ""), site.url).href;
            const result = await lighthouseModule.default(
              url,
              {
                port: chrome.port,
                output: "json",
                logLevel: "error",
                onlyCategories: categories,
              },
              // Lighthouse's default config is its mobile preset.
              preset === "desktop" ? lighthouseModule.desktopConfig : undefined,
            );
            if (!result?.lhr)
              throw new Error(`Lighthouse returned no result for ${url}`);
            const checked = lighthouseResult.safeParse(result.lhr);
            if (!checked.success)
              throw new Error(
                `Lighthouse's result for ${url} is unusable${result.lhr.runtimeError ? ` (${result.lhr.runtimeError.message})` : ""}: ${checked.error.issues
                  .map((issue) => `${issue.path.join(".")} ${issue.message}`)
                  .join("; ")}`,
              );
            const lhr = checked.data;
            if (lhr.configSettings.formFactor !== preset)
              throw new Error(
                `Lighthouse ran ${url} as ${lhr.configSettings.formFactor}, not ${preset}`,
              );
            lighthouseVersion = lhr.lighthouseVersion;
            userAgent = lhr.userAgent;
            benchmarks.push(lhr.environment.benchmarkIndex);
            samples[route][preset].push(categoryScores(lhr));
            if (rawDir) {
              mkdirSync(rawDir, { recursive: true });
              const slug = route === "/" ? "home" : route.slice(1);
              writeFileSync(
                path.join(rawDir, `${slug}-${preset}-${run}.json`),
                JSON.stringify(result.lhr),
              );
            }
          }
    } finally {
      await chrome.kill();
      site.child.kill("SIGTERM");
    }
  }
  const results = resultsSchema.parse({
    schemaVersion: 2,
    capturedAt: new Date().toISOString(),
    lighthouse: lighthouseVersion || "not run",
    environment: {
      cpus: os.availableParallelism(),
      memoryGiB: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
      node: process.version,
      userAgent: userAgent || "not run",
      benchmarkIndex: benchmarks.length ? median(benchmarks) : 0,
    },
    runs,
    scope,
    routes: Object.fromEntries(
      Object.entries(samples).map(([route, byPreset]) => [
        route,
        Object.fromEntries(
          Object.entries(byPreset).map(([preset, list]) => [
            preset,
            {
              median: Object.fromEntries(
                categories.map((c) => [c, median(list.map((s) => s[c]))]),
              ),
              samples: list,
            },
          ]),
        ),
      ]),
    ),
    unmeasuredRoutes,
    wallSeconds:
      Math.round(Number(process.hrtime.bigint() - started) / 1e7) / 100,
  });
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(results, null, 2)}\n`);
  return results;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.plan)
      process.stdout.write(`${JSON.stringify(measurementPlan(options))}\n`);
    else {
      const results = await measure(options);
      const measured = Object.keys(results.routes);
      process.stdout.write(
        `Lighthouse measured ${measured.length} of ${measured.length + results.unmeasuredRoutes.length} routes in ${results.wallSeconds}s${measured.length ? `: ${measured.join(", ")}` : "; the range reached none"}\n`,
      );
    }
  } catch (error) {
    process.stderr.write(
      `lighthouse-scores: ${error instanceof Error ? error.message : String(error)}; fix the cause above and rerun bun x nx run tooling-perf:lighthouse\n`,
    );
    process.exitCode = 1;
  }
}
