import process from "node:process";
import { z } from "zod";

// llmlint: ignore-file[changed_behavior_has_e2e] This helper has no browser interface: it builds the environment the Lighthouse CLIs and their specs hand to the subprocesses they start. child-environment.spec.ts drives it, and every subprocess those specs start runs under it.

/**
 * The environment a subprocess of the Lighthouse tooling runs under: only the
 * variables it names, each read from `caller` and checked, plus the values it
 * sets itself — never the whole ambient environment.
 *
 * A required variable must be present; an optional one is forwarded when it is
 * set and non-empty, so a caller clearing a variable with `NAME=` drops it.
 * Every value forwarded or set is one line without a NUL, which is what a
 * process environment can carry.
 */

const variableName = z.string().regex(/^[A-Z_][A-Z0-9_]*$/, {
  message: "must be an upper-case environment variable name",
});
const variableValue = z
  .string()
  .min(1)
  .refine((value) => !/[\0\n\r]/.test(value), {
    message: "must be one line without a NUL",
  });

/** What Nx, and the bun that starts it, read from the environment here. */
export const nxVariables = [
  "CI",
  "NX_CACHE_DIRECTORY",
  "NX_DAEMON",
  "NX_NO_CLOUD",
  "NX_TUI",
  "NX_WORKSPACE_DATA_DIRECTORY",
  "BUN_INSTALL",
  "TMPDIR",
  "XDG_CACHE_HOME",
];

function checked(name, value) {
  const parsed = variableValue.safeParse(value);
  if (!parsed.success)
    throw new Error(
      `environment variable ${name} ${parsed.error.issues[0]?.message ?? "is invalid"}`,
    );
  return parsed.data;
}

/**
 * @param {{ required?: readonly string[], optional?: readonly string[], set?: Record<string, string> }} [options]
 * @param {Record<string, string | undefined>} [caller]
 * @returns {Record<string, string>}
 */
export function childEnvironment(
  { required = ["PATH", "HOME"], optional = [], set = {} } = {},
  caller = process.env,
) {
  /** @type {Record<string, string>} */
  const environment = {};
  for (const name of required) {
    variableName.parse(name);
    if (caller[name] === undefined)
      throw new Error(`environment variable ${name} is required but unset`);
    environment[name] = checked(name, caller[name]);
  }
  for (const name of optional) {
    variableName.parse(name);
    const value = caller[name];
    if (value !== undefined && value !== "")
      environment[name] = checked(name, value);
  }
  for (const [name, value] of Object.entries(set)) {
    variableName.parse(name);
    environment[name] = checked(name, value);
  }
  return environment;
}
