import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { categoryMarks } from "./logos";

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

describe("the research category marks a category card shows", () => {
  test("map each declared CV logo to the module generated for it", async () => {
    expect(Object.keys(categoryMarks).sort()).toEqual(
      declared.map(({ source }) => source).sort(),
    );
    for (const { name, source } of declared) {
      const generated: unknown = await import(
        new URL(`./assets/optimized/${name}.ts`, import.meta.url).href
      );
      expect(categoryMarks[source], source).toBe(
        Reflect.get(Object(generated), "default"),
      );
    }
  });
});
