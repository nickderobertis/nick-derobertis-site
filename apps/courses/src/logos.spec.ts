import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { logoMaskImage, universityLogo, universityLogos } from "./logos";

// The manifest's own parser (@site/image-manifest) validates every entry
// wherever it is optimized; this reads only the names and sources compared.
const declared = z
  .object({
    images: z.array(
      z.object({
        // The name becomes an import path below, so only a plain file-name
        // stem is accepted: no separators, dots or traversal.
        name: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
        source: z.string(),
      }),
    ),
  })
  .parse(
    JSON.parse(
      readFileSync(join(import.meta.dirname, "assets", "images.json"), "utf8"),
    ),
  )
  .images.filter(({ source }) => source.startsWith("cv:"));

describe("the university logos a course pane shows", () => {
  test("map each declared CV logo to the module generated for it", async () => {
    expect(Object.keys(universityLogos).sort()).toEqual(
      declared.map(({ source }) => source).sort(),
    );
    for (const { name, source } of declared) {
      const generated: unknown = await import(
        new URL(`./assets/optimized/${name}.ts`, import.meta.url).href
      );
      expect(universityLogos[source], source).toBe(
        Reflect.get(Object(generated), "default"),
      );
    }
  });

  test("resolve a course's university by its id, and nothing for none", () => {
    expect(universityLogo("uf")).toBe(universityLogos["cv:uf:logo_base64"]);
    expect(universityLogo(undefined)).toBeUndefined();
    expect(universityLogo("fsu")).toBeUndefined();
  });

  test("mask a logo through every derivative at the resolution it is drawn at", () => {
    expect(
      logoMaskImage({
        width: 120,
        height: 40,
        src: "/logo-120.png",
        sources: [
          {
            type: "image/avif",
            srcSet: "/logo-60.avif 60w, /logo-120.avif 120w",
          },
          { type: "image/webp", srcSet: "/logo-120.webp 120w" },
        ],
      }),
    ).toBe(
      'image-set(url("/logo-60.avif") 0.50x type("image/avif"), url("/logo-120.avif") 1.00x type("image/avif"), url("/logo-120.webp") 1.00x type("image/webp"), url("/logo-120.png") 1.00x)',
    );
  });
});
