import { readFileSync } from "node:fs";
import { iconGlyphs, isIconClass } from "@site/design-system/icon-glyphs";
import { describe, expect, test } from "vitest";
import {
  cvIconClasses,
  declaredSources,
  logoOwners,
  uncoveredCvLogoFieldProblems,
  undeclaredCvLogoProblems,
  unmappedIconClassProblems,
  unselectedOwnerCollectionProblems,
} from "./cv-icons";

// llmlint: ignore-block[boundary_inputs_validated] The vendored CV is read here only to be walked for the icon classes and logos it names; data-access-core's validators are what hold it to its schema, in bundled.spec.ts.
const vendored: unknown = JSON.parse(
  readFileSync("libs/data-access-core/vendor/codegen/cv.json", "utf8"),
);
const vendoredSchema: unknown = JSON.parse(
  readFileSync("libs/data-access-core/vendor/codegen/cv.schema.json", "utf8"),
);
// llmlint: ignore-end[boundary_inputs_validated]

/** The records of one top-level CV collection, as plain objects. */
function records(collection: string): Record<string, unknown>[] {
  const value: unknown =
    vendored && typeof vendored === "object"
      ? Reflect.get(vendored, collection)
      : undefined;
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> =>
        Boolean(item && typeof item === "object"),
      )
    : [];
}

/** Every skill, nested ones included, as plain objects. */
function skills(
  items: unknown[] = records("skills"),
): Record<string, unknown>[] {
  return items.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record: Record<string, unknown> = { ...item };
    const children = Array.isArray(record.children) ? record.children : [];
    return [record, ...skills(children)];
  });
}

describe("the vendored CV schema's logo fields", () => {
  test("each is routed to an owning app or accounted for elsewhere", () => {
    expect(uncoveredCvLogoFieldProblems(vendoredSchema)).toEqual([]);
  });

  test("a logo field the tables do not cover fails, naming the definition and the field", () => {
    const fixture = {
      properties: { logo_banner: {} },
      $defs: {
        University: { properties: { logo_base64: {}, name: {} } },
        Course: {
          properties: { logo_png: {}, logo_fa_icon_class_str: {} },
        },
        Plain: {},
      },
    };
    expect(uncoveredCvLogoFieldProblems(fixture, logoOwners, {})).toEqual([
      "the CV schema declares the logo field (root).logo_banner, which scripts/workspace/cv-icons.ts neither routes to an owning app in logoOwners nor accounts for in logoFieldsHeldElsewhere. Add a logoOwners row naming its collection and the app that shows it, or a logoFieldsHeldElsewhere entry saying what holds it instead.",
      "the CV schema declares the logo field Course.logo_png, which scripts/workspace/cv-icons.ts neither routes to an owning app in logoOwners nor accounts for in logoFieldsHeldElsewhere. Add a logoOwners row naming its collection and the app that shows it, or a logoFieldsHeldElsewhere entry saying what holds it instead.",
    ]);
    expect(
      uncoveredCvLogoFieldProblems(fixture, [], {
        "(root).logo_banner": "fixture",
        "Course.logo_png": "fixture",
      }),
    ).toEqual([
      "the CV schema declares the logo field University.logo_base64, which scripts/workspace/cv-icons.ts neither routes to an owning app in logoOwners nor accounts for in logoFieldsHeldElsewhere. Add a logoOwners row naming its collection and the app that shows it, or a logoFieldsHeldElsewhere entry saying what holds it instead.",
    ]);
  });

  test("the fields recorded as not drawn hold what their entries say", () => {
    expect(
      records("software_projects")
        .filter((project) => project.logo_svg_text && !project.logo_url)
        .map((project) => project.name),
    ).toEqual([]);
    expect(
      skills()
        .filter((skill) => skill.logo_url || skill.logo_asset_id)
        .map((skill) => skill.name),
    ).toEqual([]);
    expect(skills().length).toBeGreaterThan(0);
  });
});

describe("the vendored CV's icon classes", () => {
  test("each maps to a glyph in the design system's one table", () => {
    expect(unmappedIconClassProblems(vendored, isIconClass)).toEqual([]);
  });

  test("are the ones the table records for them", () => {
    const named = cvIconClasses(vendored);
    expect(named.length).toBeGreaterThan(0);
    for (const iconClass of named)
      expect(iconGlyphs).toHaveProperty([iconClass]);
  });

  test("a fixture entry naming a class the table lacks fails, naming the entry and the class", () => {
    const fixture = {
      research: {
        categories: [
          { id: "liquidity", logo_fa_icon_class_str: "fas fa-tint" },
          { id: "fixture-category", logo_fa_icon_class_str: "fas fa-rocket" },
        ],
      },
      awards: [{ id: "no-icon" }],
    };
    expect(unmappedIconClassProblems(fixture, isIconClass)).toEqual([
      'research.categories[1] "fixture-category" names the icon class "fas fa-rocket", which the glyph table in libs/design-system/src/icon-glyphs.ts does not map. Add a row mapping "fas fa-rocket" to a glyph @fortawesome/free-solid-svg-icons or @fortawesome/free-brands-svg-icons exports, with the reason beside it if that glyph is a substitute.',
    ]);
    expect(
      unmappedIconClassProblems(
        [{ logo_fa_icon_class_str: "fas fa-x" }],
        () => false,
      ),
    ).toEqual([
      '[0] names the icon class "fas fa-x", which the glyph table in libs/design-system/src/icon-glyphs.ts does not map. Add a row mapping "fas fa-x" to a glyph @fortawesome/free-solid-svg-icons or @fortawesome/free-brands-svg-icons exports, with the reason beside it if that glyph is a substitute.',
    ]);
  });
});

describe("the vendored CV's university, award and research-category logos", () => {
  test("each has a declared original in the app that shows it", () => {
    expect(
      undeclaredCvLogoProblems(vendored, (owner) =>
        declaredSources(".", owner),
      ),
    ).toEqual([]);
  });

  test("each owner's collection path selects records of its kind", () => {
    expect(unselectedOwnerCollectionProblems(vendored, vendoredSchema)).toEqual(
      [],
    );
  });

  test("a collection path that selects no record of its kind fails, naming the path", () => {
    const [university, award, category] = logoOwners;
    if (!university || !award || !category)
      throw new Error(
        "logoOwners must keep its university, award and research category rows",
      );
    const owners = [
      ...logoOwners,
      { ...university, collection: "research.universities" },
      { ...award, collection: "universities" },
      { ...category, definition: "NoSuchDefinition" },
    ];
    expect(
      unselectedOwnerCollectionProblems(vendored, vendoredSchema, owners),
    ).toEqual([
      "logoOwners routes the university logo through the collection path \"research.universities\", which selects no University record in the vendored CV data. Point that row's collection at the path that holds the CV's University records, in scripts/workspace/cv-icons.ts.",
      "logoOwners routes the award logo through the collection path \"universities\", which selects no Award record in the vendored CV data. Point that row's collection at the path that holds the CV's Award records, in scripts/workspace/cv-icons.ts.",
      "logoOwners routes the research category logo through the collection path \"research.categories\", which selects no NoSuchDefinition record in the vendored CV data. Point that row's collection at the path that holds the CV's NoSuchDefinition records, in scripts/workspace/cv-icons.ts.",
    ]);
  });

  test("a fixture logo with no declared original fails, naming the entity and how to add it", () => {
    const fixture = {
      universities: [
        { id: "uf", logo_base64: "data:image/png;base64,AAAA" },
        { id: "fsu", logo_base64: "data:image/png;base64,AAAA" },
        { id: "no-logo" },
      ],
      awards: [{ id: "fixture-award", logo_svg_text: "<svg/>" }],
      research: {
        categories: [{ id: "fixture-category", logo_svg_text: "<svg/>" }],
      },
    };
    const declared = (owner: string) =>
      new Set(owner === "apps/courses" ? ["cv:uf:logo_base64"] : []);
    expect(undeclaredCvLogoProblems(fixture, declared)).toEqual([
      'university "fsu" names its logo_base64 logo, but apps/courses/src/assets/images.json declares no original with the source "cv:fsu:logo_base64". To add it, decode that image into apps/courses/src/assets/originals/, declare it in images.json with "source": "cv:fsu:logo_base64", run just optimize-images, and map that source to the generated module in apps/courses/src/logos.ts.',
      'award "fixture-award" names its logo_svg_text logo, but apps/awards/src/assets/images.json declares no original with the source "cv:fixture-award:logo_svg_text". To add it, write that SVG text, unchanged, into apps/awards/src/assets/originals/, declare it in images.json with "source": "cv:fixture-award:logo_svg_text", run just optimize-images, and map that source to the generated module in apps/awards/src/logos.ts.',
      'research category "fixture-category" names its logo_svg_text logo, but apps/research/src/assets/images.json declares no original with the source "cv:fixture-category:logo_svg_text". To add it, write that SVG text, unchanged, into apps/research/src/assets/originals/, declare it in images.json with "source": "cv:fixture-category:logo_svg_text", run just optimize-images, and map that source to the generated module in apps/research/src/logos.ts.',
    ]);
    expect(undeclaredCvLogoProblems({ research: 3 }, declared)).toEqual([]);
    expect(undeclaredCvLogoProblems({ awards: [null, 1] }, declared)).toEqual(
      [],
    );
    expect(declaredSources(".", "apps/no-such-app").size).toBe(0);
  });
});
