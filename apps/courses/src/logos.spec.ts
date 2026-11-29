import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { universityLogo, universityLogos } from "./logos";

// The manifest's own parser (@site/image-manifest) validates every entry
// wherever it is optimized; this reads only the names and sources compared.
const declared = z
  .object({
    images: z.array(z.object({ name: z.string(), source: z.string() })),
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
});
