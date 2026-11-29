import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * The slice is validated where it is imported, so what proves that is an
 * import. Each case loads `./data` fresh — once over the committed research
 * file, and once over a slice the schema rejects — and the refusal under test
 * is that import failing rather than a caller inspecting a return value.
 *
 * The rejection is read by its message rather than by `instanceof`: the module
 * under test is loaded into a fresh registry, so it closes over its own copy of
 * the validators, and the class it throws is not the one this file would import.
 */
afterEach(() => {
  vi.doUnmock("./research-slice.json");
  vi.resetModules();
});

describe("the committed research slice", () => {
  it("exports the committed domain once the schema has accepted it", async () => {
    const { research } = await import("./data");

    expect(research.projects?.length).toBeGreaterThan(0);
    expect(research.categories?.length).toBeGreaterThan(0);
    // The page draws each category's mark from its own derivative, so the
    // slice it reads carries no SVG text.
    expect(
      research.categories?.filter((category) => "logo_svg_text" in category),
    ).toEqual([]);
  });

  it("refuses at import when the slice does not satisfy the schema", async () => {
    // A project carrying an id but neither the title nor the status
    // the schema requires beside it.
    vi.resetModules();
    vi.doMock("./research-slice.json", () => ({
      default: { projects: [{ id: "a-paper" }] },
    }));

    await expect(import("./data")).rejects.toThrow(
      "CV research domain failed schema validation",
    );
  });
});
