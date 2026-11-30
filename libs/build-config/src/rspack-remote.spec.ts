import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NxAppRspackPlugin } from "@nx/rspack/app-plugin.js";
import { afterEach, describe, expect, test } from "vitest";
import { z } from "zod";
import { composedArtifactRoot } from "./composed-artifact";
import { PathIndependentFederationIdsPlugin } from "./path-independent-ids";
import { remoteRegistry } from "./remote-registry";
import {
  remoteConfig,
  remoteMap,
  remoteOutputPath,
  sharedSingletons,
} from "./rspack-remote";

// `@nx/rspack`'s app plugin reads the app it is configuring from the task
// environment Nx sets around a build, and normalizes the paths it was given
// against that project's root. Building a remote's configuration outside such
// a task is not something this function supports, so each case declares the
// build task it is standing in rather than asserting against a stand-in plugin.
function inBuildTaskFor(project: string) {
  process.env.NX_TASK_TARGET_PROJECT = project;
  process.env.NX_TASK_TARGET_TARGET = "build";
}

afterEach(() => {
  delete process.env.NX_TASK_TARGET_PROJECT;
  delete process.env.NX_TASK_TARGET_TARGET;
});

// Every remote is served from its own directory below the Pages project base,
// and a host reaches it through a `<alias>@<url>` entry. Both halves come from
// the same two committed inputs, so they are read here rather than restated.
const { pagesBase } = z
  .object({ pagesBase: z.string().regex(/^\/[a-z0-9-]+$/) })
  .parse(
    JSON.parse(
      readFileSync("libs/data-access-core/src/site.config.json", "utf8"),
    ),
  );

describe("federation remote map", () => {
  test("points each host entry at the remote's own published container", () => {
    expect(remoteMap(["awards", "timeline"])).toEqual({
      awards: `awards@${pagesBase}/remotes/awards/remoteEntry.js`,
      timeline: `timeline@${pagesBase}/remotes/timeline/remoteEntry.js`,
    });
  });

  test("resolves a hyphenated project to its camel-case federation alias", () => {
    expect(remoteMap(["home-cards"])).toEqual({
      homeCards: `homeCards@${pagesBase}/remotes/home-cards/remoteEntry.js`,
    });
  });

  test("composes nothing when a host declares no child remotes", () => {
    expect(remoteMap([])).toEqual({});
  });
});

describe("remote build configuration", () => {
  test("pins a remote's entry, public path, and exposed route boundary", () => {
    inBuildTaskFor("awards");
    const config = remoteConfig("awards", { skeleton: true });

    expect(config.entry).toBe("./apps/awards/src/main.tsx");
    // The declaration generator resolves each expose from the compiler's
    // context, which rspack captures when the compiler is constructed.
    expect(config.context).toBe(resolve("apps/awards"));
    expect(config.output).toMatchObject({
      publicPath: `${pagesBase}/remotes/awards/`,
      uniqueName: "awards",
    });
    const federation = config.plugins.at(-1);
    expect(federation).toMatchObject({
      _options: {
        name: "awards",
        filename: "remoteEntry.js",
        exposes: {
          "./Page": "./src/page.tsx",
          "./Skeleton": "./src/skeleton.tsx",
        },
        remotes: {},
      },
    });
  });

  test("exposes no skeleton for a remote no host renders one from", () => {
    inBuildTaskFor("bio");

    expect(remoteConfig("bio").plugins.at(-1)).toMatchObject({
      _options: { exposes: { "./Page": "./src/page.tsx" } },
    });
    // toMatchObject above cannot say a key is absent, and the plugin declares
    // its options as a private member, so reaching the exposes it was built
    // with is what lets the absence be asserted rather than assumed.
    // llmlint: ignore[suppressions_justified] The escape is necessary because `_options` is a private member of Module Federation's plugin, so no public type exposes it and there is nothing to narrow through; the assertion names only the one field the absence is asserted on. Dropping it would leave `not.toHaveProperty("./Skeleton")` unwritable, and toMatchObject above cannot say a key is absent -- so the assertion this whole test exists to make would become an assumption.
    expect(
      (
        remoteConfig("bio").plugins.at(-1) as unknown as {
          _options: { exposes: object };
        }
      )._options.exposes,
    ).not.toHaveProperty("./Skeleton");
  });

  test("compiles the exposes it declares into declarations for its hosts", () => {
    inBuildTaskFor("bio");

    expect(remoteConfig("bio").plugins.at(-1)).toMatchObject({
      _options: {
        dts: {
          generateTypes: {
            tsConfigPath: "tsconfig.app.json",
            generateAPITypes: false,
            deleteTypesFolder: false,
            abortOnError: true,
          },
          consumeTypes: false,
        },
      },
    });
  });

  test("gives a host the child remotes it was configured with", () => {
    inBuildTaskFor("home");
    const remotes = remoteMap(["awards"]);

    expect(remoteConfig("home", { remotes }).plugins.at(-1)).toMatchObject({
      _options: { name: "home", remotes },
    });
  });

  // The plugin adds its split-chunks group to the `optimization` Nx's app
  // plugin writes, which replaces whatever it finds, so it has to come after;
  // and every federation module name it rewrites is under the workspace root.
  test("assigns federation ids from the workspace root, after Nx's optimization", () => {
    inBuildTaskFor("awards");
    const { plugins } = remoteConfig("awards");
    const nx = plugins.findIndex(
      (plugin) => plugin instanceof NxAppRspackPlugin,
    );
    const ids = plugins.findIndex(
      (plugin) => plugin instanceof PathIndependentFederationIdsPlugin,
    );

    expect(nx).toBeGreaterThanOrEqual(0);
    expect(ids).toBeGreaterThan(nx);
    expect(plugins[ids]).toMatchObject({ root: resolve() });
  });

  test("falls back to the project name when a build is not a registered remote", () => {
    inBuildTaskFor("shell");
    expect(remoteConfig("shell").plugins.at(-1)).toMatchObject({
      _options: { name: "shell" },
    });
  });
});

describe("federated share scope", () => {
  test("builds every container from the share scope the host supplies", () => {
    inBuildTaskFor("awards");

    expect(remoteConfig("awards").plugins.at(-1)).toMatchObject({
      _options: { shared: sharedSingletons },
    });
  });

  test("shares the libraries a route would otherwise duplicate per container", () => {
    expect(sharedSingletons).toMatchObject({
      "@site/route-state": { singleton: true, requiredVersion: false },
      "@site/design-system": { singleton: true, requiredVersion: false },
      "@site/data-access-core/validators": {
        singleton: true,
        requiredVersion: false,
      },
      zod: { singleton: true, requiredVersion: false },
    });
  });

  test("keeps react and react-dom the only eager pair", () => {
    // An eager share is resolved during share-scope startup rather than when a
    // route asks for it, which is the work the shell's `loaded-first` strategy
    // exists to defer. react and react-dom are the exception because every
    // container's own entry chunk uses them before it reaches a boundary.
    expect(
      Object.entries(sharedSingletons)
        .filter(([, config]) => "eager" in config)
        .map(([name]) => name),
    ).toEqual(["react", "react-dom"]);
    expect(sharedSingletons).toMatchObject({
      react: { singleton: true, requiredVersion: false, eager: true },
      "react-dom": { singleton: true, requiredVersion: false, eager: true },
    });
  });
});

// Nx restores a cached build from the outputs its `project.json` declares, and
// each app restates the directory its rspack build writes there. An app whose
// declared output drifted from that directory would replay a cache hit that
// restores nothing the composer reads, so each one is held to the module the
// build takes its path from.
const buildOutputs = z.object({
  targets: z.object({ build: z.object({ outputs: z.array(z.string()) }) }),
});

function declaredBuildOutputs(app: string) {
  return buildOutputs.parse(
    JSON.parse(readFileSync(`apps/${app}/project.json`, "utf8")),
  ).targets.build.outputs;
}

describe("the bundle directory a build declares as its output", () => {
  test.each(Object.keys(remoteRegistry))(
    "%s declares the directory its remote build writes",
    (app) => {
      expect(declaredBuildOutputs(app)).toContain(
        `{workspaceRoot}/${remoteOutputPath(app)}`,
      );
    },
  );

  test("the shell declares the directory its host build writes", () => {
    expect(declaredBuildOutputs("shell")).toContain(
      `{workspaceRoot}/${composedArtifactRoot}`,
    );
  });
});
