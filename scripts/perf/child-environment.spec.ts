import { describe, expect, it } from "vitest";
import { childEnvironment } from "./child-environment.mjs";

/**
 * The environment every Lighthouse subprocess runs under: only what it names,
 * each value checked, never the caller's whole environment.
 */

const caller = {
  PATH: "/usr/bin",
  HOME: "/home/runner",
  NX_DAEMON: "false",
  NX_CACHE_DIRECTORY: "",
  OPENAI_API_KEY: "secret",
};

describe("child environment", () => {
  it("forwards only the named variables, dropping a cleared one, and adds what it sets", () => {
    expect(
      childEnvironment(
        {
          optional: ["NX_DAEMON", "NX_CACHE_DIRECTORY", "CI"],
          set: { PORT: "4000" },
        },
        caller,
      ),
    ).toEqual({
      PATH: "/usr/bin",
      HOME: "/home/runner",
      NX_DAEMON: "false",
      PORT: "4000",
    });
  });

  it("refuses an unset required variable, naming it", () => {
    expect(() =>
      childEnvironment({ required: ["HOME"] }, { PATH: "/usr/bin" }),
    ).toThrow("environment variable HOME is required but unset");
  });

  it("refuses a value an environment cannot carry, naming the variable", () => {
    expect(() =>
      childEnvironment({ optional: ["CI"] }, { ...caller, CI: "1\nX=2" }),
    ).toThrow("environment variable CI must be one line without a NUL");
    expect(() =>
      childEnvironment({ required: [], set: { PORT: "" } }, caller),
    ).toThrow("environment variable PORT");
  });

  it("refuses a name that is not an environment variable", () => {
    expect(() =>
      childEnvironment({ required: [], optional: ["path;rm"] }, caller),
    ).toThrow("must be an upper-case environment variable name");
  });
});
