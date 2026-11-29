import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  appSourceModules,
  cvDataReachableFrom,
  cvPayloadFiles,
} from "./cv-data-reachability.mjs";

/**
 * Which CV data a feature can reach at all, read out of the module graph its
 * build compiles rather than out of the bytes that build emitted.
 *
 * The bundle budgets beside this file hold a payload to a ceiling, and the
 * artifact gate sweeps the composed output for CV content. Neither says a
 * domain is *unreachable*: a ceiling is a size, and a sweep is a sample of
 * strings, so a domain that arrived in a chunk minified, re-encoded or merely
 * unsampled passes both. This asks the question the other two cannot — which
 * committed CV file each feature's own modules can follow an import to — so a
 * domain that is not among them is one no chunk of that app can hold.
 */

/**
 * The domain each feature reads. `software` is the one place the two names
 * differ: the CV calls the domain `software_projects`.
 */
const featureDomains = {
  courses: "courses",
  research: "research",
  skills: "skills",
  software: "software_projects",
  timeline: "timeline",
};

/**
 * The library each feature reads that domain through, and the domain file its
 * own module graph must reach — exactly one, and its own.
 */
const featureLibraries = {
  courses: "data-access-courses",
  research: "data-access-research",
  skills: "data-access-skills",
  software: "data-access-software",
  timeline: "data-access-timeline",
};

// `Object.keys` is typed `string[]` because a value can carry keys its type does
// not declare. This object is the literal above and carries no others, so the
// assertion narrows back to what that literal already says rather than claiming
// anything the compiler cannot see.
const features = Object.keys(featureDomains) as (keyof typeof featureDomains)[];

function domainFile(domain: string) {
  return `libs/data-access-core/vendor/codegen/domains/${domain}.json`;
}

/**
 * The vendored CV files each feature's graph reaches: its own domain file,
 * except for research, which reads a committed slice of its domain without
 * the categories' SVG text (libs/data-access-research/src/research-slice.json,
 * which scripts/workspace/research-slice.spec.ts holds to the vendored data)
 * and so reaches no vendored CV file at all.
 */
const ownSlices: Partial<Record<keyof typeof featureDomains, string>> = {
  // llmlint: ignore[code_lands_in_the_domain_that_owns_it] This entry records that the research page reads its generated slice (ruling a32) rather than the full research domain, which is the reachability fact this table exists to state.
  research: "libs/data-access-research/src/research-slice.json",
};

function expectedPayload(app: keyof typeof featureDomains) {
  return ownSlices[app] ? [] : [domainFile(featureDomains[app])];
}

/**
 * The module rspack is configured to build an app from, taken from that app's
 * own rspack configuration rather than restated here, so the walk below is
 * anchored to the entry the real build compiles. Nx's app plugin reads the app
 * it configures from the build task Nx sets around it, so the configuration is
 * loaded inside that task's environment, as `nx run <app>:build` loads it.
 */
const buildEntrySchema = z.object({
  entry: z.string().regex(/^\.\/apps\/[a-z-]+\/src\/[\w.-]+\.tsx?$/),
});

async function declaredBuildEntry(app: string) {
  process.env.NX_TASK_TARGET_PROJECT = app;
  process.env.NX_TASK_TARGET_TARGET = "build";
  try {
    const { default: config } = await import(
      `../../apps/${app}/rspack.config.ts`
    );
    return buildEntrySchema.parse(config).entry.slice("./".length);
  } finally {
    delete process.env.NX_TASK_TARGET_PROJECT;
    delete process.env.NX_TASK_TARGET_TARGET;
  }
}

describe("what CV data each feature's build graph can reach", () => {
  it("walks the entry the app's own build declares", async () => {
    for (const app of features)
      expect(appSourceModules(app)).toContain(await declaredBuildEntry(app));
  });

  it.each(features)(
    "gives %s its own domain file and no other CV data",
    (app) => {
      const reached = cvDataReachableFrom(appSourceModules(app));

      expect(reached.payloadFiles).toEqual(expectedPayload(app));
      const slice = ownSlices[app];
      if (slice) expect(reached.files).toContain(slice);
    },
  );

  it.each(features)("reaches it through the %s domain library", (app) => {
    const reached = cvDataReachableFrom(appSourceModules(app));

    expect(reached.files).toContain(
      `libs/${featureLibraries[app]}/src/data.ts`,
    );
  });

  it("leaves the awards pane reaching no CV data at all", () => {
    // Awards fetches its published slice and validates the response, so its
    // bundle holds the validators and none of the data. It is the control for
    // the five above: the same walk over a pane that reads a CV domain without
    // bundling one comes back empty.
    expect(
      cvDataReachableFrom(appSourceModules("awards")).payloadFiles,
    ).toEqual([]);
  });

  it("still finds all eight files where they really are", () => {
    // The bundled client is what the five features used to read, and it imports
    // the aggregate and every domain. Finding all of them is what says an empty
    // result above is a graph that holds no CV data rather than a walk that
    // sees none.
    const reached = cvDataReachableFrom([
      "libs/data-access-core/src/bundled.ts",
    ]);

    expect(reached.payloadFiles).toEqual(cvPayloadFiles());
    expect(reached.payloadFiles).toHaveLength(8);
  });

  it.each(features)(
    "carries only the %s domain into the library that publishes it",
    (app) => {
      const reached = cvDataReachableFrom([
        `libs/${featureLibraries[app]}/src/index.ts`,
      ]);

      expect(reached.payloadFiles).toEqual(expectedPayload(app));
    },
  );
});
