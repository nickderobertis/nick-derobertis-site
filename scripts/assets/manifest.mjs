// The one parser of an owner's `src/assets/images.json`. It imports nothing
// but the standard library, so a reader of the declarations, such as the
// workspace's image-provenance specs, validates them exactly as the pipeline
// does without loading an encoder.

/** A refusal of the caller's input, as opposed to a fault in the pipeline. */
export class UsageError extends Error {}

const kebabCase = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const originalPath = /^originals\/[A-Za-z0-9._-]+\.(?:jpe?g|png|svg)$/;

/** Validates one owner's images.json at the boundary, naming the entry and field it refuses. */
export function parseManifest(text, manifestPath) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new UsageError(
      `${manifestPath} is not valid JSON (${error.message})`,
    );
  }
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !Array.isArray(parsed.images) ||
    Object.keys(parsed).length !== 1
  )
    throw new UsageError(
      `${manifestPath} must be {"images": [...]} with no other keys`,
    );
  const names = new Set();
  return parsed.images.map((entry, index) => {
    const at = `${manifestPath} images[${index}]`;
    if (!entry || typeof entry !== "object")
      throw new UsageError(`${at} must be an object`);
    const keys = Object.keys(entry).sort().join(",");
    if (keys !== "name,original,source,widths")
      throw new UsageError(
        `${at} must have exactly name, original, widths and source`,
      );
    const { name, original, widths, source } = entry;
    if (typeof name !== "string" || !kebabCase.test(name))
      throw new UsageError(`${at} name must be kebab-case`);
    if (names.has(name))
      throw new UsageError(`${at} repeats the name "${name}"`);
    names.add(name);
    if (typeof original !== "string" || !originalPath.test(original))
      throw new UsageError(
        `${at} (${name}) original must be originals/<file>.jpg, .jpeg, .png or .svg`,
      );
    if (typeof source !== "string" || source.length === 0)
      throw new UsageError(`${at} (${name}) source must record provenance`);
    const svg = original.endsWith(".svg");
    if (
      !Array.isArray(widths) ||
      (svg && widths.length !== 0) ||
      (!svg && widths.length === 0) ||
      !widths.every(
        (width, i) =>
          Number.isInteger(width) &&
          width > 0 &&
          (i === 0 || width > widths[i - 1]),
      )
    )
      throw new UsageError(
        `${at} (${name}) widths must be ${svg ? "[] for an SVG" : "ascending positive integers"}`,
      );
    return { name, original, widths, source };
  });
}
