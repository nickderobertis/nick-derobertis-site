// The types of manifest.mjs, for the TypeScript readers of `images.json`
// outside this project, whose configs do not type-check JavaScript.

/** One validated `images.json` entry. */
export interface ManifestEntry {
  name: string;
  original: string;
  widths: number[];
  source: string;
}

/** A refusal of the caller's input, as opposed to a fault in the pipeline. */
export class UsageError extends Error {}

/** Validates one owner's images.json at the boundary, naming the entry and field it refuses. */
export function parseManifest(
  text: string,
  manifestPath: string,
): ManifestEntry[];
