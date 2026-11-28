import type { Compiler, RuleSetRule } from "@rspack/core";

/** The file types `just optimize-images` writes, and the only images any app imports. */
export const imageAssetTest = /\.(?:avif|webp|jpe?g|png|svg)$/;

/**
 * Every image is emitted as its own file under this name, in the client build
 * and the prerender build alike. Both name a file by the same hash of the same
 * bytes, so the URL a prerendered fragment carries is the one the hydrated
 * page renders and the one the client build emitted.
 */
export const imageAssetFilename = "[name].[contenthash:16][ext]";

/**
 * The rule both builds share. Nx's app plugin inlines any image under 10 kB as
 * a `data:` URI, which would serve a visitor bytes no derivative holds, so an
 * image is always a resource here. The prerender build only needs the URL —
 * the client build emits the file — so it passes `emit: false`.
 */
export function imageAssetRule(emit: boolean): RuleSetRule {
  return {
    test: imageAssetTest,
    type: "asset/resource",
    generator: { filename: imageAssetFilename, emit },
  };
}

/**
 * Applies `imageAssetRule` after Nx's app plugin has written its own image
 * rule, which a rule declared in the configuration would precede and so lose
 * to; listed after `NxAppRspackPlugin`, the last matching rule is this one.
 */
export class ImageAssetsPlugin {
  apply(compiler: Compiler) {
    compiler.options.module.rules.push(imageAssetRule(true));
  }
}
