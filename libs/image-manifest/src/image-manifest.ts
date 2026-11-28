/**
 * The one parser of an owner's `src/assets/images.json`. `just optimize-images`
 * writes derivatives from what it returns, and every reader of the
 * declarations — the workspace's image specs and the shell's image journeys —
 * validates them through it too, so no reader holds a declaration to rules
 * the pipeline does not. It imports nothing, so a reader loads no encoder,
 * and it is its own project so that only a change to this contract, never a
 * build-configuration change, selects the encoding pipeline's spec.
 */

/** One validated `images.json` entry. */
export interface ImageManifestEntry {
  /** Kebab-case, unique within the owner; the generated module's file name. */
  name: string;
  /** The original's path relative to `src/assets/`. */
  original: string;
  /** Ascending positive integers in CSS px; `[]` for an SVG, never empty otherwise. */
  widths: number[];
  /** Where the original's bytes came from. */
  source: string;
}

/** A refusal of a manifest, naming the file, the entry and the field. */
export class ImageManifestError extends Error {}

const kebabCase = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const originalPath = /^originals\/[A-Za-z0-9._-]+\.(?:jpe?g|png|svg)$/;

function ascendingPositiveIntegers(widths: unknown[]): widths is number[] {
  return widths.every(
    (width, i) =>
      typeof width === "number" &&
      Number.isInteger(width) &&
      width > 0 &&
      (i === 0 || width > Number(widths[i - 1])),
  );
}

function parseEntry(
  entry: unknown,
  at: string,
  names: Set<string>,
): ImageManifestEntry {
  if (!entry || typeof entry !== "object" || Array.isArray(entry))
    throw new ImageManifestError(`${at} must be an object`);
  const keys = Object.keys(entry).sort().join(",");
  if (
    keys !== "name,original,source,widths" ||
    !("name" in entry) ||
    !("original" in entry) ||
    !("widths" in entry) ||
    !("source" in entry)
  )
    throw new ImageManifestError(
      `${at} must have exactly name, original, widths and source`,
    );
  const { name, original, widths, source } = entry;
  if (typeof name !== "string" || !kebabCase.test(name))
    throw new ImageManifestError(`${at} name must be kebab-case`);
  if (names.has(name))
    throw new ImageManifestError(`${at} repeats the name "${name}"`);
  names.add(name);
  if (typeof original !== "string" || !originalPath.test(original))
    throw new ImageManifestError(
      `${at} (${name}) original must be originals/<file>.jpg, .jpeg, .png or .svg`,
    );
  if (typeof source !== "string" || source.length === 0)
    throw new ImageManifestError(
      `${at} (${name}) source must record provenance`,
    );
  const svg = original.endsWith(".svg");
  if (
    !Array.isArray(widths) ||
    (widths.length === 0) !== svg ||
    !ascendingPositiveIntegers(widths)
  )
    throw new ImageManifestError(
      `${at} (${name}) widths must be ${svg ? "[] for an SVG" : "ascending positive integers"}`,
    );
  return { name, original, widths, source };
}

/** Validates one owner's images.json at the boundary, naming the entry and field it refuses. */
export function parseImageManifest(
  text: string,
  manifestPath: string,
): ImageManifestEntry[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new ImageManifestError(
      `${manifestPath} is not valid JSON (${error instanceof Error ? error.message : String(error)})`,
    );
  }
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !("images" in parsed) ||
    !Array.isArray(parsed.images) ||
    Object.keys(parsed).length !== 1
  )
    throw new ImageManifestError(
      `${manifestPath} must be {"images": [...]} with no other keys`,
    );
  const names = new Set<string>();
  return parsed.images.map((entry: unknown, index: number) =>
    parseEntry(entry, `${manifestPath} images[${index}]`, names),
  );
}
