import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type RspackOptions, rspack } from "@rspack/core";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { ImageAssetsPlugin, imageAssetRule } from "./image-assets";

const publicPath = "/nick-derobertis-site/remotes/research/";
// Well under the 10 kB below which Nx's app plugin would inline it.
const logo =
  '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4"/></svg>';

let scratch: string;

/** The image rule Nx's app plugin writes into every client build. */
const nxImageRule: {
  test: RegExp;
  type: "asset";
  parser: { dataUrlCondition: { maxSize: number } };
} = {
  test: /\.(avif|bmp|gif|ico|jpe?g|png|svg|webp)$/,
  type: "asset",
  parser: { dataUrlCondition: { maxSize: 10_000 } },
};

/** Compiles an entry that imports one image and exports the URL it resolved to. */
async function compile(label: string, options: Partial<RspackOptions>) {
  const output = join(scratch, label);
  const compiler = rspack({
    mode: "production",
    target: "node",
    context: scratch,
    entry: join(scratch, "entry.js"),
    output: {
      path: output,
      filename: "entry.cjs",
      library: { type: "commonjs2" },
      publicPath,
    },
    optimization: { minimize: false },
    ...options,
  });
  await new Promise<void>((resolve, reject) =>
    compiler.run((error, stats) => {
      const failure =
        error ?? (stats?.hasErrors() ? new Error(stats.toString()) : null);
      compiler.close(() => (failure ? reject(failure) : resolve()));
    }),
  );
  const files = (await readdir(output)).sort();
  // The bundle is CommonJS outside this module graph, so Node loads it.
  const built: unknown = createRequire(import.meta.url)(
    join(output, "entry.cjs"),
  );
  const url =
    built && typeof built === "object" && "default" in built
      ? built.default
      : undefined;
  return { url, files };
}

beforeAll(async () => {
  scratch = await mkdtemp(join(tmpdir(), "image-assets-"));
  await writeFile(join(scratch, "logo.svg"), logo);
  await writeFile(
    join(scratch, "entry.js"),
    'import url from "./logo.svg";\nexport default url;\n',
  );
});

afterAll(async () => {
  await rm(scratch, { recursive: true, force: true });
});

describe("image assets", () => {
  test("a client build emits even a small image as its own file rather than inlining it", async () => {
    const inlined = await compile("nx-only", {
      module: { rules: [nxImageRule] },
    });
    // The failure this plugin exists for: Nx alone serves a `data:` URI.
    expect(String(inlined.url)).toMatch(/^data:image\/svg\+xml/);

    const client = await compile("client", {
      module: { rules: [nxImageRule] },
      plugins: [new ImageAssetsPlugin()],
    });
    expect(client.url).toMatch(
      /^\/nick-derobertis-site\/remotes\/research\/logo\.[0-9a-f]{16}\.svg$/,
    );
    const emitted = String(client.url).slice(publicPath.length);
    expect(client.files).toContain(emitted);
    expect(await readFile(join(scratch, "client", emitted), "utf8")).toBe(logo);
  });

  test("a prerender build resolves the same URL without writing the file", async () => {
    const client = await compile("client-again", {
      module: { rules: [nxImageRule] },
      plugins: [new ImageAssetsPlugin()],
    });
    const prerender = await compile("prerender", {
      module: { rules: [imageAssetRule(false)] },
    });
    expect(prerender.url).toBe(client.url);
    const emitted = String(client.url).slice(publicPath.length);
    expect(existsSync(join(scratch, "prerender", emitted))).toBe(false);
    expect(prerender.files).toEqual(["entry.cjs"]);
  });
});
