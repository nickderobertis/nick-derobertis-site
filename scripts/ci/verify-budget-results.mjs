import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { z } from "zod";

// Holds CI's budget-result wiring to the list in budget-results.json: every
// budgets file and budget is listed, each measuring Nx target saves its report
// where its `outputs` restore it, its job uploads that report whatever the
// check said, and the collect-only `budget-results` job reads every upload on
// every pull request and every base push, waited on by nothing.
// Runs under bun, whose YAML parser reads the workflows; the workspace root
// is the one argument, defaulting to the working directory.
//
// llmlint: ignore-file[changed_behavior_has_e2e] This is a repository contract verifier with no browser interface: it reads committed configuration and exits non-zero, so nothing it does is observable to a visitor. budget-results-workflow.spec.ts drives this exact command as a real subprocess over the committed tree and over copies of it with each wiring fault planted.

const listPath = "scripts/ci/budget-results.json";
const repair = `align the wiring with ${listPath}, then rerun just check`;
// Directories the collecting action never reads production budgets from, and
// trees that hold no committed configuration.
const skippedDirectories = new Set([
  "fixture",
  "fixtures",
  "__fixtures__",
  "testdata",
  "conformance",
  "node_modules",
  "dist",
  "tmp",
]);

const listSchema = z.strictObject({
  collector: z.strictObject({
    workflow: z.string().min(1),
    job: z.string().min(1),
  }),
  budgetFiles: z.array(
    z.strictObject({
      file: z.string().min(1),
      measurements: z.array(
        z.strictObject({
          project: z.string().min(1),
          target: z.string().min(1),
          report: z.string().min(1),
          workflow: z.string().min(1),
          job: z.string().min(1),
          runs: z.array(z.string().min(1)).min(1),
        }),
      ),
      budgets: z.record(
        z.string(),
        z.union([
          z.string().min(1),
          z.strictObject({ notMeasured: z.string().min(1) }),
        ]),
      ),
    }),
  ),
});
const budgetsFileSchema = z.looseObject({
  budgets: z.array(
    z.looseObject({
      id: z.string().min(1),
      labels: z.array(z.string()).optional(),
    }),
  ),
});
const targetSchema = z.looseObject({
  cache: z.boolean().optional(),
  inputs: z.array(z.union([z.string(), z.looseObject({})])).optional(),
  outputs: z.array(z.string()).optional(),
  options: z
    .looseObject({
      command: z.string().optional(),
      commands: z
        .array(z.union([z.string(), z.looseObject({ command: z.string() })]))
        .optional(),
      cwd: z.string().optional(),
    })
    .optional(),
});
const projectSchema = z.looseObject({
  name: z.string().min(1),
  targets: z.record(z.string(), targetSchema).optional(),
});
const nxSchema = z.looseObject({
  defaultBase: z.string().min(1),
  targetDefaults: z
    .record(z.string(), z.looseObject({ cache: z.boolean().optional() }))
    .optional(),
});
const stepSchema = z.looseObject({
  if: z.union([z.string(), z.boolean()]).optional(),
  uses: z.string().optional(),
  run: z.string().optional(),
  with: z.record(z.string(), z.unknown()).optional(),
});
const concurrencySchema = z.union([
  z.string(),
  z.looseObject({
    group: z.string(),
    "cancel-in-progress": z.union([z.boolean(), z.string()]).optional(),
  }),
]);
const jobSchema = z.looseObject({
  needs: z.union([z.string(), z.array(z.string())]).optional(),
  if: z.union([z.string(), z.boolean()]).optional(),
  permissions: z.unknown().optional(),
  concurrency: concurrencySchema.optional(),
  steps: z.array(stepSchema).optional(),
});
const workflowSchema = z.looseObject({
  on: z.unknown(),
  concurrency: concurrencySchema.optional(),
  jobs: z.record(z.string(), jobSchema),
});

const args = process.argv.slice(2);
const root = path.resolve(args[0] ?? ".");
if (args.length > 1 || !existsSync(path.join(root, "nx.json"))) {
  console.error(
    `verify-budget-results: expected at most one argument naming a workspace root that holds nx.json, got ${JSON.stringify(args)}; pass the workspace root or run it from there`,
  );
  process.exit(2);
}
const problems = [];

function readParsed(file, schema, parse) {
  const text = readFileSync(path.join(root, file), "utf8");
  const parsed = schema.safeParse(parse(text));
  if (!parsed.success)
    throw new Error(
      `${file} is not the expected shape: ${parsed.error.message}`,
    );
  return parsed.data;
}

function walk(directory, found) {
  for (const entry of readdirSync(path.join(root, directory), {
    withFileTypes: true,
  })) {
    if (entry.name.startsWith(".") && entry.name !== ".github") continue;
    const relative = directory ? `${directory}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (!skippedDirectories.has(entry.name)) walk(relative, found);
    } else found.push(relative);
  }
  return found;
}

const always = (condition) =>
  typeof condition === "string" &&
  condition.replace(/^\$\{\{\s*|\s*\}\}$/g, "").trim() === "always()";
const needsOf = (job) => (job.needs === undefined ? [] : [job.needs].flat());
const commandsOf = (target) =>
  [
    target.options?.command,
    ...(target.options?.commands ?? []).map((entry) =>
      typeof entry === "string" ? entry : entry.command,
    ),
  ].filter((command) => command !== undefined);
const globMatches = (pattern, name) =>
  new RegExp(
    `^${pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*")}$`,
  ).test(name);

/** A concurrency group two pushes can share lets one cancel or replace the other. */
function checkConcurrency(where, concurrency) {
  if (concurrency === undefined) return;
  const group =
    typeof concurrency === "string" ? concurrency : concurrency.group;
  if (!/github\.(sha|run_id)\b/.test(group))
    problems.push(
      `${where} concurrency group ${JSON.stringify(group)} can be shared by two pushes to the base branch; key it on github.sha`,
    );
  const cancel =
    typeof concurrency === "string"
      ? undefined
      : concurrency["cancel-in-progress"];
  if (cancel !== undefined && cancel !== false)
    problems.push(
      `${where} concurrency sets cancel-in-progress ${JSON.stringify(cancel)}; set it to false`,
    );
}

function main() {
  const list = readParsed(listPath, listSchema, JSON.parse);
  const nx = readParsed("nx.json", nxSchema, JSON.parse);
  const files = walk("", []);
  const projects = new Map(
    files
      .filter((file) => path.basename(file) === "project.json")
      .map((file) => {
        const project = readParsed(file, projectSchema, JSON.parse);
        return [project.name, { ...project, root: path.dirname(file) }];
      }),
  );
  const workflows = new Map(
    files
      .filter((file) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(file))
      .map((file) => [
        file,
        readParsed(file, workflowSchema, (text) => Bun.YAML.parse(text)),
      ]),
  );

  const budgetFiles = files.filter((file) =>
    /^budgets\.ya?ml$/.test(path.basename(file)),
  );
  for (const file of budgetFiles)
    if (!list.budgetFiles.some((entry) => entry.file === file))
      problems.push(
        `${file} is a budgets file ${listPath} does not list; add its entry with each budget's measurement or the reason CI does not measure it`,
      );

  const measured = new Map();
  for (const entry of list.budgetFiles) {
    if (!budgetFiles.includes(entry.file)) {
      problems.push(
        `${listPath} lists ${entry.file}, which is not a budgets file here; remove its entry`,
      );
      continue;
    }
    const declared = readParsed(entry.file, budgetsFileSchema, (text) =>
      Bun.YAML.parse(text),
    ).budgets;
    const byKey = new Map(
      entry.measurements.map((measurement) => [
        `${measurement.project}:${measurement.target}`,
        measurement,
      ]),
    );
    for (const budget of declared) {
      const listed = entry.budgets[budget.id];
      if (listed === undefined) {
        problems.push(
          `budget ${budget.id} in ${entry.file} is missing from ${listPath}; name the target that measures it or why CI does not`,
        );
        continue;
      }
      if (typeof listed !== "string") continue;
      if (!byKey.has(listed))
        problems.push(
          `budget ${budget.id} names ${listed}, which is not one of ${entry.file}'s listed measurements`,
        );
    }
    for (const id of Object.keys(entry.budgets))
      if (!declared.some((budget) => budget.id === id))
        problems.push(
          `${listPath} lists budget ${id}, which ${entry.file} does not hold; remove it`,
        );
    for (const measurement of entry.measurements) {
      measurement.excludedLabels = checkMeasurement(
        entry.file,
        measurement,
        projects,
        nx,
        workflows,
      );
      measured.set(`${measurement.project}:${measurement.target}`, measurement);
    }
    // A label the command always excludes is known only once it is read.
    for (const budget of declared) {
      const listed = entry.budgets[budget.id];
      const measurement = typeof listed === "string" && byKey.get(listed);
      const label =
        measurement &&
        (budget.labels ?? []).find((name) =>
          measurement.excludedLabels.includes(name),
        );
      if (label)
        problems.push(
          `budget ${budget.id} is listed as measured by ${listed}, whose command always excludes its label ${label}; list why CI does not measure it`,
        );
    }
  }

  for (const [name, project] of projects)
    for (const [targetName, target] of Object.entries(project.targets ?? {}))
      if (
        commandsOf(target).some((command) =>
          /\bonebudgetspec\s+check\b/.test(command),
        ) &&
        !measured.has(`${name}:${targetName}`)
      )
        problems.push(
          `${name}:${targetName} runs onebudgetspec check but ${listPath} lists no measurement for it; list it under its budgets file`,
        );

  checkCollector(list, nx, workflows, [...measured.values()]);
  checkOwnInputs(list, projects);
}

/** Returns the labels the measuring command always excludes. */
function checkMeasurement(file, measurement, projects, nx, workflows) {
  const where = `${measurement.project}:${measurement.target}`;
  const target = projects.get(measurement.project)?.targets?.[
    measurement.target
  ];
  if (!target) {
    problems.push(
      `${where}, the target ${listPath} names for ${file}, does not exist`,
    );
    return [];
  }
  const command = commandsOf(target).find((candidate) =>
    /\bonebudgetspec\s+check\b/.test(candidate),
  );
  const cwd = target.options?.cwd ?? ".";
  const fromCwd = (relative) => path.normalize(path.join(cwd, relative));
  const words = command?.split(/\s+/) ?? [];
  if (!command || !words.some((word) => fromCwd(word) === file))
    problems.push(`${where} does not run onebudgetspec check on ${file}`);
  const saved = words.indexOf("--save-results");
  if (saved === -1 || fromCwd(words[saved + 1] ?? "") !== measurement.report)
    problems.push(
      `${where} does not save its report to ${measurement.report}; pass --save-results ${measurement.report} to its onebudgetspec check`,
    );
  const cached =
    target.cache ?? nx.targetDefaults?.[measurement.target]?.cache ?? false;
  const projectRoot = projects.get(measurement.project).root;
  const restored = (target.outputs ?? []).some((output) => {
    const resolved = path.normalize(
      output
        .replace("{workspaceRoot}/", "")
        .replace("{projectRoot}", projectRoot),
    );
    return (
      resolved === measurement.report ||
      measurement.report.startsWith(`${resolved}/`)
    );
  });
  if (cached && !restored)
    problems.push(
      `${where} is cached but its outputs do not name ${measurement.report}, so a cached run would not restore the report; add {workspaceRoot}/${measurement.report} to its outputs`,
    );

  const job = workflows.get(measurement.workflow)?.jobs[measurement.job];
  if (!job) {
    problems.push(
      `job ${measurement.job} in ${measurement.workflow}, which ${listPath} says runs ${where}, does not exist`,
    );
    return [];
  }
  const steps = job.steps ?? [];
  const last = Math.max(
    ...measurement.runs.map((run) => {
      const index = steps.findIndex((step) => step.run?.trim() === run);
      if (index === -1)
        problems.push(
          `job ${measurement.job} in ${measurement.workflow} has no step running ${JSON.stringify(run)}`,
        );
      return index;
    }),
  );
  const name = `budget-check-results-${measurement.job}`;
  const upload = steps.findIndex(
    (step) =>
      step.uses?.startsWith("actions/upload-artifact@") &&
      step.with?.name === name,
  );
  if (upload === -1)
    problems.push(
      `job ${measurement.job} in ${measurement.workflow} does not upload ${measurement.report} as ${name}; add an actions/upload-artifact step after its check`,
    );
  else {
    const step = steps[upload];
    if (!always(step.if))
      problems.push(
        `the ${name} upload in ${measurement.workflow} is skipped after a failed check; give it if: always()`,
      );
    if (upload < last)
      problems.push(
        `the ${name} upload in ${measurement.workflow} runs before the check that saves ${measurement.report}; move it after`,
      );
    const paths = String(step.with?.path ?? "")
      .split("\n")
      .map((line) => path.normalize(line.trim()).replace(/\/$/, ""))
      .filter((line) => line !== ".");
    if (
      !paths.some(
        (uploaded) =>
          uploaded === measurement.report ||
          measurement.report.startsWith(`${uploaded}/`),
      )
    )
      problems.push(
        `the ${name} upload in ${measurement.workflow} does not include ${measurement.report}; add it to the step's path`,
      );
  }

  const excluded = [];
  for (let index = 0; index < words.length - 1; index += 1)
    if (words[index] === "--exclude-label") excluded.push(words[index + 1]);
  return excluded;
}

/**
 * The spec driving this verifier runs in tooling-ci's `test` target, which
 * reaches a change only through the inputs it names. Those stay narrow, so
 * tooling-ci's other specs do not run for unrelated changes, and so they must
 * name each file whose wiring this verifier reads.
 */
function checkOwnInputs(list, projects) {
  const owner = [...projects.values()].find(
    (project) => project.root === path.dirname(listPath),
  );
  const inputs = owner?.targets?.test?.inputs ?? [];
  const wanted = [
    "{workspaceRoot}/**/budgets.yaml",
    `{workspaceRoot}/${list.collector.workflow}`,
    ...list.budgetFiles.flatMap((entry) =>
      entry.measurements.flatMap((measurement) => [
        `{workspaceRoot}/${measurement.workflow}`,
        `{workspaceRoot}/${projects.get(measurement.project)?.root}/project.json`,
      ]),
    ),
  ];
  for (const input of new Set(wanted))
    if (!inputs.includes(input))
      problems.push(
        `the test target in ${path.dirname(listPath)}/project.json does not take ${input} as an input, so a change to it would not rerun this check; add it`,
      );
}

function checkCollector(list, nx, workflows, measurements) {
  const { workflow: file, job: jobName } = list.collector;
  const workflow = workflows.get(file);
  const job = workflow?.jobs[jobName];
  if (!workflow || !job) {
    problems.push(`${file} has no ${jobName} job; add the collect-only job`);
    return;
  }
  const where = `${jobName} in ${file}`;
  const on = workflow.on;
  const events =
    typeof on === "string"
      ? { [on]: null }
      : Array.isArray(on)
        ? Object.fromEntries(on.map((event) => [event, null]))
        : (on ?? {});
  if (!("pull_request" in events))
    problems.push(`${file} does not run on pull_request`);
  else {
    const filter = events.pull_request ?? {};
    for (const key of ["paths", "paths-ignore", "branches", "branches-ignore"])
      if (key in filter)
        problems.push(
          `${file} filters pull_request by ${key}, so some pull requests save no budget results; remove the filter`,
        );
    if (
      "types" in filter &&
      !["opened", "synchronize", "reopened"].every((type) =>
        [filter.types].flat().includes(type),
      )
    )
      problems.push(
        `${file} limits pull_request types; include opened, synchronize and reopened`,
      );
  }
  const push = events.push ?? {};
  if (
    !("push" in events) ||
    (push.branches !== undefined &&
      ![push.branches].flat().includes(nx.defaultBase))
  )
    problems.push(
      `${file} does not run on push to ${nx.defaultBase}, so the base branch's budget history is never saved`,
    );
  checkConcurrency(file, workflow.concurrency);
  checkConcurrency(where, job.concurrency);

  if (!always(job.if))
    problems.push(
      `${where} does not run after a failed check; give it if: always()`,
    );
  for (const measurement of measurements)
    if (
      measurement.workflow !== file ||
      !needsOf(job).includes(measurement.job)
    )
      problems.push(
        `${where} does not need ${measurement.job}, so it can collect before that job's report is uploaded`,
      );
  const permissions = JSON.stringify(
    Object.entries(job.permissions ?? {}).sort(),
  );
  const wanted = JSON.stringify(
    Object.entries({
      actions: "read",
      contents: "read",
      "pull-requests": "write",
    }).sort(),
  );
  if (permissions !== wanted)
    problems.push(
      `${where} must hold exactly contents: read, actions: read and pull-requests: write`,
    );
  const steps = job.steps ?? [];
  if (steps.some((step) => step.run !== undefined))
    problems.push(
      `${where} runs a command; a collect-only job runs no budget command`,
    );
  const action = steps.find((step) =>
    step.uses?.startsWith("nickderobertis/onebudgetspec-github-action@"),
  );
  if (!action)
    problems.push(`${where} does not use onebudgetspec-github-action`);
  else {
    const inputs = action.with ?? {};
    if (String(inputs["collect-only"]) !== "true")
      problems.push(`${where} must set collect-only: true`);
    const pattern = String(inputs["saved-results-artifacts"] ?? "");
    for (const measurement of measurements) {
      const name = `budget-check-results-${measurement.job}`;
      if (!pattern || !globMatches(pattern, name))
        problems.push(
          `${where} does not read the ${name} upload; set saved-results-artifacts to a pattern matching it`,
        );
    }
  }
  for (const [otherName, otherJob] of Object.entries(workflow.jobs))
    if (needsOf(otherJob).includes(jobName))
      problems.push(
        `${otherName} in ${file} waits for ${jobName}; nothing may wait for the collect-only job`,
      );
}

try {
  main();
} catch (error) {
  problems.push(error instanceof Error ? error.message : String(error));
}
if (problems.length > 0) {
  for (const problem of problems)
    console.error(`verify-budget-results: ${problem}`);
  console.error(`verify-budget-results: ${repair}`);
  process.exit(1);
}
