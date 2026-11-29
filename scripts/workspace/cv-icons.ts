import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

/** One place in the CV data that names something the site must render. */
interface Entity {
  /** How a maintainer finds it: its collection and its id. */
  where: string;
  record: Record<string, unknown>;
}

function entities(cv: unknown): Entity[] {
  const found: Entity[] = [];
  const visit = (value: unknown, path: string) => {
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        visit(item, `${path}[${index}]`);
      });
      return;
    }
    if (!value || typeof value !== "object") return;
    const record: Record<string, unknown> = { ...value };
    const name = [record.id, record.name, record.title].find(
      (key): key is string => typeof key === "string",
    );
    found.push({ where: name ? `${path} "${name}"` : path, record });
    for (const [key, child] of Object.entries(record))
      visit(child, path ? `${path}.${key}` : key);
  };
  visit(cv, "");
  return found;
}

/**
 * Every icon class the CV data names that the glyph table does not map, each
 * as the sentence a maintainer needs: which entry names it, which class, and
 * where to add the row. `Icon` draws nothing for such a class, so without this
 * a re-vendor naming a new icon would quietly render no icon at all.
 */
export function unmappedIconClassProblems(
  cv: unknown,
  isMapped: (iconClass: string) => boolean,
): string[] {
  return entities(cv).flatMap(({ where, record }) => {
    const iconClass = record.logo_fa_icon_class_str;
    if (typeof iconClass !== "string" || isMapped(iconClass)) return [];
    return [
      `${where} names the icon class "${iconClass}", which the glyph table in libs/design-system/src/icon-glyphs.ts does not map. Add a row mapping "${iconClass}" to a glyph @fortawesome/free-solid-svg-icons or @fortawesome/free-brands-svg-icons exports, with the reason beside it if that glyph is a substitute.`,
    ];
  });
}

/** Every icon class the CV data names, in the order it names them. */
export function cvIconClasses(cv: unknown): string[] {
  return [
    ...new Set(
      entities(cv).flatMap(({ record }) =>
        typeof record.logo_fa_icon_class_str === "string"
          ? [record.logo_fa_icon_class_str]
          : [],
      ),
    ),
  ];
}

/** One kind of CV logo: the collection it lives in, its field and its owning app. */
export interface LogoOwner {
  kind: string;
  /** The `$defs` entry of the vendored cv.schema.json that declares the field. */
  definition: string;
  collection: string;
  field: "logo_base64" | "logo_svg_text";
  owner: string;
}

// llmlint: ignore-block[code_lands_in_the_domain_that_owns_it] Workspace tooling that routes each CV logo source to its owning app must name those owners; uncoveredCvLogoFieldProblems, driven over the vendored schema in cv-icons.spec.ts, holds this table to every logo field the CV declares.
/** Which app owns each kind of CV logo, and the collection it lives in. */
export const logoOwners: readonly LogoOwner[] = [
  {
    kind: "university",
    definition: "University",
    collection: "universities",
    field: "logo_base64",
    owner: "apps/courses",
  },
  {
    kind: "award",
    definition: "Award",
    collection: "awards",
    field: "logo_svg_text",
    owner: "apps/awards",
  },
  {
    kind: "research category",
    definition: "ResearchCategory",
    collection: "research.categories",
    field: "logo_svg_text",
    owner: "apps/research",
  },
];

/**
 * The CV's logo fields that `logoOwners` deliberately does not route, each
 * keyed `<definition>.<field>` with what holds it instead. Any
 * `logo_fa_icon_class_str` is held wherever it appears, because
 * unmappedIconClassProblems walks every entry of the data for it.
 */
export const logoFieldsHeldElsewhere: Readonly<Record<string, string>> = {
  "SoftwareProject.logo_base64":
    "apps/software/src/logo-originals.ts's undeclaredLogos, which apps/software/src/logo-originals.spec.ts drives over the vendored projects",
  "SoftwareProject.logo_url":
    "apps/software/src/logo-originals.ts's undeclaredLogos, which apps/software/src/logo-originals.spec.ts drives over the vendored projects",
  "SoftwareProject.logo_svg_text":
    "not drawn: a software card draws its project's logo_base64 or logo_url original, and cv-icons.spec.ts fails when a vendored project carries logo_svg_text without logo_url",
  "Skill.logo_url":
    "not drawn: the skills page shows no logos, as the live site's did not, and cv-icons.spec.ts fails when a vendored skill carries one",
  "Skill.logo_asset_id":
    "not drawn: the skills page shows no logos, as the live site's did not, and cv-icons.spec.ts fails when a vendored skill carries one",
};
// llmlint: ignore-end[code_lands_in_the_domain_that_owns_it]

const schemaSchema = z.object({
  properties: z.record(z.string(), z.unknown()).optional(),
  $defs: z
    .record(
      z.string(),
      z.object({
        properties: z.record(z.string(), z.unknown()).optional(),
        required: z.array(z.string()).optional(),
      }),
    )
    .optional(),
});

/**
 * Every logo field the CV's JSON Schema declares that neither `logoOwners`
 * routes to an owning app nor `logoFieldsHeldElsewhere` accounts for, each
 * naming the definition and field and where to add it. A logo field a future
 * CV release adds therefore fails here rather than being silently skipped.
 */
export function uncoveredCvLogoFieldProblems(
  schema: unknown,
  owners: readonly LogoOwner[] = logoOwners,
  elsewhere: Readonly<Record<string, string>> = logoFieldsHeldElsewhere,
): string[] {
  const read = schemaSchema.parse(schema);
  const definitions: [string, Record<string, unknown> | undefined][] = [
    ["(root)", read.properties],
    ...Object.entries(read.$defs ?? {}).map(
      ([name, definition]): [string, Record<string, unknown> | undefined] => [
        name,
        definition.properties,
      ],
    ),
  ];
  const routed = new Set(
    owners.map(({ definition, field }) => `${definition}.${field}`),
  );
  return definitions.flatMap(([definition, properties]) =>
    Object.keys(properties ?? {})
      .filter((field) => field.startsWith("logo_"))
      .filter((field) => field !== "logo_fa_icon_class_str")
      .map((field) => `${definition}.${field}`)
      .filter((key) => !routed.has(key) && !Object.hasOwn(elsewhere, key))
      .map(
        (key) =>
          `the CV schema declares the logo field ${key}, which scripts/workspace/cv-icons.ts neither routes to an owning app in logoOwners nor accounts for in logoFieldsHeldElsewhere. Add a logoOwners row naming its collection and the app that shows it, or a logoFieldsHeldElsewhere entry saying what holds it instead.`,
      ),
  );
}

const manifestSchema = z.object({
  images: z.array(z.object({ source: z.string().min(1) })),
});

/** The sources an owner's `images.json` declares, or none when it has no manifest. */
export function declaredSources(root: string, owner: string): Set<string> {
  const path = join(root, owner, "src/assets/images.json");
  if (!existsSync(path)) return new Set();
  const read = manifestSchema.safeParse(JSON.parse(readFileSync(path, "utf8")));
  if (!read.success)
    throw new Error(`${path} is invalid:\n${z.prettifyError(read.error)}`);
  return new Set(read.data.images.map(({ source }) => source));
}

function collection(cv: unknown, dotted: string): unknown[] {
  let value: unknown = cv;
  for (const key of dotted.split(".")) {
    if (!value || typeof value !== "object") return [];
    value = Reflect.get(value, key);
  }
  return Array.isArray(value) ? value : [];
}

/**
 * Every `logoOwners` row whose collection path selects no record of its
 * definition's kind in the CV data, each naming the path. A record is of that
 * kind when it carries every property the vendored schema's definition
 * requires and no property the definition does not declare. Without this, a
 * path that drifted from the CV's shape would select nothing, and
 * undeclaredCvLogoProblems would pass because it found no logo to check.
 */
export function unselectedOwnerCollectionProblems(
  cv: unknown,
  schema: unknown,
  owners: readonly LogoOwner[] = logoOwners,
): string[] {
  const definitions = schemaSchema.parse(schema).$defs ?? {};
  return owners.flatMap(({ kind, definition, collection: at }) => {
    const declared = definitions[definition];
    const isKind = (item: unknown): boolean => {
      if (!declared || !item || typeof item !== "object") return false;
      const keys = Object.keys(item);
      const allowed = Object.keys(declared.properties ?? {});
      return (
        (declared.required ?? []).every((key) => keys.includes(key)) &&
        keys.every((key) => allowed.includes(key))
      );
    };
    if (collection(cv, at).some(isKind)) return [];
    return [
      `logoOwners routes the ${kind} logo through the collection path "${at}", which selects no ${definition} record in the vendored CV data. Point that row's collection at the path that holds the CV's ${definition} records, in scripts/workspace/cv-icons.ts.`,
    ];
  });
}

/**
 * Every university, award and research category whose CV logo no declared
 * original records as its source, each as the sentence a maintainer needs to
 * add one. A page renders only a logo its remote ships as a derivative, so a
 * logo the CV gains without an original would otherwise render nothing.
 */
export function undeclaredCvLogoProblems(
  cv: unknown,
  sources: (owner: string) => ReadonlySet<string>,
): string[] {
  return logoOwners.flatMap(({ kind, collection: at, field, owner }) =>
    collection(cv, at).flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const id: unknown = Reflect.get(item, "id");
      const logo: unknown = Reflect.get(item, field);
      if (typeof id !== "string" || typeof logo !== "string") return [];
      const source = `cv:${id}:${field}`;
      if (sources(owner).has(source)) return [];
      const how =
        field === "logo_base64"
          ? "decode that image"
          : "write that SVG text, unchanged,";
      return [
        `${kind} "${id}" names its ${field} logo, but ${owner}/src/assets/images.json declares no original with the source "${source}". To add it, ${how} into ${owner}/src/assets/originals/, declare it in images.json with "source": "${source}", run just optimize-images, and map that source to the generated module in ${owner}/src/logos.ts.`,
      ];
    }),
  );
}
