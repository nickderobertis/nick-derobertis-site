import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { ModuleFederationPlugin } from "@module-federation/enhanced/rspack";
import { rspack } from "@rspack/core";
import { afterAll, describe, expect, test } from "vitest";
import {
  federationSharesGroup,
  PathIndependentFederationIdsPlugin,
  pathIndependentName,
  selects,
  shareChunkName,
} from "./path-independent-ids";
import { remoteConfig } from "./rspack-remote";

/**
 * The split-chunks options a remote's production build really runs with: one
 * remote's own configuration, Nx's app plugin and this one included, handed to
 * rspack the way a build task hands it over, so the groups read back are the
 * ones Nx generated rather than a copy of them. Nx's plugin reads the project
 * from the task environment and writes its groups only for a production
 * build, so both are declared for the call and then put back.
 */
function generatedCacheGroups() {
  const saved = {
    NODE_ENV: process.env.NODE_ENV,
    NX_TASK_TARGET_PROJECT: process.env.NX_TASK_TARGET_PROJECT,
    NX_TASK_TARGET_TARGET: process.env.NX_TASK_TARGET_TARGET,
  };
  Object.assign(process.env, {
    NODE_ENV: "production",
    NX_TASK_TARGET_PROJECT: "awards",
    NX_TASK_TARGET_TARGET: "build",
  });
  try {
    const splitChunks = rspack(remoteConfig("awards")).options.optimization
      .splitChunks;
    if (typeof splitChunks !== "object" || !splitChunks.cacheGroups)
      throw new Error("Nx's app plugin wrote no split-chunks groups");
    return splitChunks.cacheGroups;
  } finally {
    for (const [key, value] of Object.entries(saved))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
  }
}

const generated = generatedCacheGroups();

/**
 * A miniature of one of this workspace's remotes: a container exposing a page,
 * two async chunks that both consume two singletons, and a third that consumes
 * only one of them. `lib-a` reaches the two pages through a module they share,
 * so Nx's `default` group bundles its consume module with that module; `lib-b`
 * is imported by all three directly, so that group gives its consume module a
 * chunk of its own -- the chunk whose id used to hash the checkout's path.
 */
const files: Record<string, string> = {
  "node_modules/lib-a/package.json": JSON.stringify({
    name: "lib-a",
    version: "1.0.0",
    main: "index.js",
  }),
  "node_modules/lib-a/index.js": 'export const a = "a";\n',
  "node_modules/lib-b/package.json": JSON.stringify({
    name: "lib-b",
    version: "1.0.0",
    main: "index.js",
  }),
  "node_modules/lib-b/index.js": 'export const b = "b";\n',
  "apps/fixture/src/main.js": 'import("./bootstrap.js");\n',
  "apps/fixture/src/bootstrap.js":
    'Promise.all([import("./one.js"), import("./two.js"), import("./three.js")]).then((pages) => console.log(pages.length));\n',
  "apps/fixture/src/common.js":
    'import { a } from "lib-a";\nexport const common = "common " + a;\n',
  "apps/fixture/src/one.js":
    'import { b } from "lib-b";\nimport { common } from "./common.js";\nexport default "one " + b + common;\n',
  "apps/fixture/src/two.js":
    'import { b } from "lib-b";\nimport { common } from "./common.js";\nexport default "two " + b + common;\n',
  "apps/fixture/src/three.js":
    'import { b } from "lib-b";\nexport default "three " + b;\n',
};

const scratch: string[] = [];

afterAll(async () => {
  await Promise.all(
    scratch.map((path) => rm(path, { recursive: true, force: true })),
  );
});

/**
 * Writes the fixture into a fresh workspace named `name`, so two calls put the
 * same tree at two absolute paths of different lengths. Both sit at the same
 * depth: the federation runtime resolves from this repository's own
 * `node_modules`, outside the fixture, and rspack reaches a module there by a
 * path relative to the context, which only the depth decides. In a real
 * checkout that runtime is inside the workspace like everything else.
 */
async function checkout(name: string) {
  const outer = await mkdtemp(join(tmpdir(), "path-independent-ids-"));
  scratch.push(outer);
  const root = join(outer, name);
  for (const [path, contents] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), contents);
  }
  return root;
}

/**
 * Builds the fixture the way a remote is built -- context at the app's own
 * root, Nx's split-chunks groups, deterministic ids, a federation container
 * sharing both libraries as singletons -- and returns every emitted script by
 * name, with its bytes, and the names of the chunks the build made.
 */
async function build(root: string, withPlugin: boolean) {
  const output = join(root, withPlugin ? "dist" : "dist-unnamed");
  const compiler = rspack({
    mode: "production",
    context: join(root, "apps/fixture"),
    entry: "./src/main.js",
    output: {
      path: output,
      publicPath: "/fixture/",
      uniqueName: "fixture",
      filename: "[name].[contenthash:16].js",
      chunkFilename: "[name].[contenthash:16].js",
    },
    optimization: {
      moduleIds: "deterministic",
      chunkIds: "deterministic",
      // The `default` group Nx's app plugin writes into every remote's build,
      // with no minimum size, since the fixture's modules are a few bytes.
      splitChunks: {
        minSize: 0,
        cacheGroups: { default: generated.default ?? false },
      },
    },
    plugins: [
      ...(withPlugin ? [new PathIndependentFederationIdsPlugin(root)] : []),
      new ModuleFederationPlugin({
        name: "fixture",
        filename: "remoteEntry.js",
        exposes: { "./Page": "./src/one.js" },
        dts: false,
        manifest: false,
        shared: {
          "lib-a": { singleton: true, requiredVersion: false },
          "lib-b": { singleton: true, requiredVersion: false },
        },
      }),
    ],
  });
  const chunkNames = await new Promise<string[]>((settled, failed) =>
    compiler.run((error, stats) => {
      const failure =
        error ?? (stats?.hasErrors() ? new Error(stats.toString()) : null);
      const names = (stats?.toJson({ chunks: true }).chunks ?? []).flatMap(
        (chunk) => chunk.names ?? [],
      );
      compiler.close(() => (failure ? failed(failure) : settled(names)));
    }),
  );
  const scripts = (await readdir(output)).filter((file) =>
    file.endsWith(".js"),
  );
  const emitted = Object.fromEntries(
    await Promise.all(
      scripts.map(
        async (file): Promise<[string, string]> => [
          file,
          await readFile(join(output, file), "utf8"),
        ],
      ),
    ),
  );
  return { emitted, chunkNames: chunkNames.sort() };
}

describe("federation ids that do not depend on the checkout", () => {
  test("two checkouts of one tree emit byte-identical scripts", async () => {
    const [near, far] = await Promise.all([
      checkout("ws"),
      checkout("a-checkout-with-a-much-longer-name"),
    ]);

    const [fromNear, fromFar] = await Promise.all([
      build(near, true),
      build(far, true),
    ]);

    expect(Object.keys(fromNear.emitted).sort()).toEqual(
      Object.keys(fromFar.emitted).sort(),
    );
    expect(fromNear.emitted).toEqual(fromFar.emitted);
    // Only the share `default` would have split out alone is named; `lib-a`
    // stays in the chunk it shares with the module importing it.
    expect(fromNear.chunkNames).toContain("federation-share-default-lib-b");
    expect(fromNear.chunkNames).not.toContain("federation-share-default-lib-a");
  });

  test("without it, the same two checkouts emit different scripts and the same chunks", async () => {
    const [near, far] = await Promise.all([
      checkout("ws"),
      checkout("a-checkout-with-a-much-longer-name"),
    ]);

    const [fromNear, fromFar, named] = await Promise.all([
      build(near, false),
      build(far, false),
      build(near, true),
    ]);

    // This is the drift the plugin exists to end: the same source, two
    // checkouts, two different bundles.
    expect(fromNear.emitted).not.toEqual(fromFar.emitted);
    // Naming a chunk changes its id and nothing else about the split: the
    // build emits as many scripts either way.
    expect(Object.keys(named.emitted)).toHaveLength(
      Object.keys(fromNear.emitted).length,
    );
  });

  test("a build whose Nx groups were never written still gets its module ids", async () => {
    const root = await checkout("ws");
    const compiler = rspack({
      mode: "production",
      context: join(root, "apps/fixture"),
      entry: "./src/main.js",
      output: { path: join(root, "dist"), uniqueName: "fixture" },
      optimization: { splitChunks: false },
      plugins: [new PathIndependentFederationIdsPlugin(root)],
    });
    const failure = await new Promise<unknown>((settled) =>
      compiler.run((error, stats) =>
        compiler.close(() =>
          settled(error ?? (stats?.hasErrors() ? stats.toString() : null)),
        ),
      ),
    );

    expect(failure).toBeNull();
  });
});

describe("the group that names a share's chunk", () => {
  // If Nx changes the group it generates, this fails rather than leaving the
  // companion claiming chunks that group no longer splits.
  test("claims what Nx's generated default group splits, just before it", () => {
    const nx = generated.default;
    if (typeof nx !== "object")
      throw new Error("Nx generated no default group");

    expect(generated.federationShares).toMatchObject({
      type: "consume-shared-module",
      chunks: nx.chunks,
      minChunks: nx.minChunks,
      priority: (nx.priority ?? 0) + 1,
    });
  });

  test("is not added where Nx wrote no default group to follow", () => {
    expect(federationSharesGroup(false)).toBeUndefined();
    expect(federationSharesGroup({})).toBeUndefined();
    expect(
      federationSharesGroup({ cacheGroups: { default: false } }),
    ).toBeUndefined();
  });

  test("selects chunks the way a group's chunks option names them", () => {
    const initial = { name: "main", canBeInitial: () => true };
    const lazy = { name: "page", canBeInitial: () => false };
    const pick = (selection: Parameters<typeof selects>[0]) =>
      [initial, lazy]
        .filter((chunk) =>
          // rspack's Chunk wraps a native chunk and has no public constructor,
          // so a chunk outside a compilation can only be a stand-in; `selects`
          // reads nothing but the name and `canBeInitial` this one carries.
          selects(selection, chunk as Parameters<typeof selects>[1]),
        )
        .map((chunk) => chunk.name);

    expect(pick(undefined)).toEqual(["page"]);
    expect(pick("async")).toEqual(["page"]);
    expect(pick("initial")).toEqual(["main"]);
    expect(pick("all")).toEqual(["main", "page"]);
    expect(pick(/^ma/)).toEqual(["main"]);
    expect(pick((chunk) => chunk.name === "page")).toEqual(["page"]);
  });
});

describe("path-independent names", () => {
  test("takes the workspace root out of a share's fallback path", () => {
    expect(
      pathIndependentName(
        "consume shared module (default) react@* (strict) (fallback: /work/a/node_modules/react/index.js)",
        "/work/a",
      ),
    ).toBe(
      "consume shared module (default) react@* (strict) (fallback: node_modules/react/index.js)",
    );
  });

  test("decodes the runtime module's data URL before taking the root out", () => {
    const encoded = `data:text/javascript,import%20__module_federation_bundler_runtime__%20from%20%22${encodeURIComponent("/work/a/node_modules/rt/index.cjs")}%22`;

    expect(pathIndependentName(encoded, "/work/a")).toBe(
      'data:text/javascript,import __module_federation_bundler_runtime__ from "node_modules/rt/index.cjs"',
    );
  });

  test("leaves a name that is not valid percent-encoding to be read as it is", () => {
    expect(pathIndependentName("provide 100% /work/a/x.js", "/work/a")).toBe(
      "provide 100% x.js",
    );
  });

  test("names a consumed share's chunk by its scope and key", () => {
    expect(
      shareChunkName(
        "consume shared module (default) @site/design-system@* (strict) (fallback: /work/a/libs/design-system/src/index.ts)",
      ),
    ).toBe("federation-share-default--site-design-system");
    expect(shareChunkName("/work/a/apps/x/src/page.tsx")).toBeUndefined();
  });
});
