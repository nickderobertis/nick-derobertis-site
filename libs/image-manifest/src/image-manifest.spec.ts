import { describe, expect, test } from "vitest";
import { ImageManifestError, parseImageManifest } from "./image-manifest";

const path = "apps/research/src/assets/images.json";
const banner = {
  name: "research-banner",
  original: "originals/research-banner.jpg",
  widths: [640, 1280],
  source: "git:fixture",
};
const logo = {
  name: "site-logo",
  original: "originals/site-logo.svg",
  widths: [],
  source: "https://example.test/logo.svg",
};

function parse(manifest: unknown) {
  return () => parseImageManifest(JSON.stringify(manifest), path);
}

describe("parseImageManifest", () => {
  test("returns every valid entry, raster and SVG alike", () => {
    expect(parse({ images: [banner, logo] })()).toEqual([banner, logo]);
  });

  test("refuses a file that is not JSON, naming the file", () => {
    expect(() => parseImageManifest("{", path)).toThrow(
      new RegExp(`^${path} is not valid JSON`),
    );
  });

  test.each([
    ["null", null],
    ["an array", [banner]],
    ["no images key", { pictures: [] }],
    ["images that are not a list", { images: {} }],
    ["an extra key", { images: [], version: 1 }],
  ])("refuses a manifest with %s", (_label, manifest) => {
    expect(parse(manifest)).toThrow(
      `${path} must be {"images": [...]} with no other keys`,
    );
  });

  const at = `${path} images[0]`;
  const { source: _source, ...withoutSource } = banner;
  test.each([
    ["is not an object", "a string", `${at} must be an object`],
    ["is an array", [banner], `${at} must be an object`],
    [
      "lacks a field",
      withoutSource,
      `${at} must have exactly name, original, widths and source`,
    ],
    [
      "has an extra field",
      { ...banner, alt: "x" },
      `${at} must have exactly name, original, widths and source`,
    ],
    [
      "has a name that is not kebab-case",
      { ...banner, name: "Research_Banner" },
      `${at} name must be kebab-case`,
    ],
    [
      "has a name that is not a string",
      { ...banner, name: 7 },
      `${at} name must be kebab-case`,
    ],
    [
      "has an original that is not an image",
      { ...banner, original: "originals/notes.txt" },
      `${at} (research-banner) original must be originals/<file>.jpg, .jpeg, .png or .svg`,
    ],
    [
      "has an original outside originals/",
      { ...banner, original: "../secret.jpg" },
      `${at} (research-banner) original must be originals/<file>.jpg, .jpeg, .png or .svg`,
    ],
    [
      "has an empty source",
      { ...banner, source: "" },
      `${at} (research-banner) source must record provenance`,
    ],
    [
      "has widths that are not a list",
      { ...banner, widths: 640 },
      `${at} (research-banner) widths must be ascending positive integers`,
    ],
    [
      "is a raster with no widths",
      { ...banner, widths: [] },
      `${at} (research-banner) widths must be ascending positive integers`,
    ],
    [
      "has widths out of order",
      { ...banner, widths: [1280, 640] },
      `${at} (research-banner) widths must be ascending positive integers`,
    ],
    [
      "has a width that is not a positive integer",
      { ...banner, widths: [0, 640.5] },
      `${at} (research-banner) widths must be ascending positive integers`,
    ],
    [
      "has a width that is not a number",
      { ...banner, widths: ["640"] },
      `${at} (research-banner) widths must be ascending positive integers`,
    ],
    [
      "is an SVG listing widths",
      { ...logo, widths: [100] },
      `${at} (site-logo) widths must be [] for an SVG`,
    ],
  ])("refuses an entry that %s, naming it", (_label, entry, message) => {
    const refusal = parse({ images: [entry] });
    expect(refusal).toThrow(ImageManifestError);
    expect(refusal).toThrow(message);
  });

  test("refuses a repeated name, naming the second entry", () => {
    expect(parse({ images: [banner, banner] })).toThrow(
      `${path} images[1] repeats the name "research-banner"`,
    );
  });
});
