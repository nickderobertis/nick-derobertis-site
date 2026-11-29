import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  softwareProjectLogoSource,
  softwareProjects,
} from "@site/data-access-software";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { type DeclaredOriginal, undeclaredLogos } from "./logo-originals";
import { softwareLogos } from "./logos";

// The manifest's own parser (@site/image-manifest) validates every entry
// wherever it is optimized; this reads it through a schema holding only the
// names and sources the logo checks compare.
const declared: DeclaredOriginal[] = z
  .object({
    images: z.array(
      z.object({
        // A slug, because a name is joined into the generated module's path.
        name: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
        source: z.string().min(1),
      }),
    ),
  })
  .parse(
    JSON.parse(
      readFileSync(join(import.meta.dirname, "assets", "images.json"), "utf8"),
    ),
  ).images;

describe("the vendored CV's software logos", () => {
  test("each has a declared original recorded with the source the CV names", () => {
    expect(undeclaredLogos(softwareProjects, declared)).toEqual([]);
  });

  test("each resolves to the derivative its card renders", () => {
    const unmapped = softwareProjects
      .map(softwareProjectLogoSource)
      .filter(
        (source): source is string =>
          source !== undefined && !(source in softwareLogos),
      );
    expect(unmapped).toEqual([]);
  });

  test("the card map gives each manifest source the module generated for it", async () => {
    const logos = declared.filter(({ name }) => name.startsWith("logo-"));
    expect(Object.keys(softwareLogos).sort()).toEqual(
      logos.map(({ source }) => source).sort(),
    );
    for (const { name, source } of logos) {
      const generated: unknown = await import(
        new URL(`./assets/optimized/${name}.ts`, import.meta.url).href
      );
      expect(softwareLogos[source], source).toBe(
        Reflect.get(Object(generated), "default"),
      );
    }
  });
});

describe("a logo the CV names without a declared original", () => {
  const originals = [
    { name: "logo-known", source: "https://example.org/a.svg" },
  ];

  test("names the project, its logo URL and how to add it", () => {
    expect(
      undeclaredLogos(
        [
          { name: "known", logo_url: "https://example.org/a.svg" },
          { name: "fixture-tool", logo_url: "https://example.org/fixture.svg" },
          { name: "no-logo" },
        ],
        originals,
      ),
    ).toEqual([
      'software project "fixture-tool" names its logo_url https://example.org/fixture.svg, but apps/software/src/assets/images.json declares no original with the source "https://example.org/fixture.svg". To add it, fetch that file once into apps/software/src/assets/originals/, declare it in images.json with "source": "https://example.org/fixture.svg", run just optimize-images, and map that source to the generated module in apps/software/src/logos.ts.',
    ]);
  });

  test("names an inline logo by the source its original must record", () => {
    expect(
      undeclaredLogos(
        [{ name: "fixture-inline", logo_base64: "data:image/png;base64,AAAA" }],
        originals,
      ),
    ).toEqual([
      'software project "fixture-inline" names its logo_base64 image, but apps/software/src/assets/images.json declares no original with the source "cv:fixture-inline:logo_base64". To add it, decode that image into apps/software/src/assets/originals/, declare it in images.json with "source": "cv:fixture-inline:logo_base64", run just optimize-images, and map that source to the generated module in apps/software/src/logos.ts.',
    ]);
  });
});
