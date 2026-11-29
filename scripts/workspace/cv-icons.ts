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
  collection: string;
  field: "logo_base64" | "logo_svg_text";
  owner: string;
}

/** Which app owns each kind of CV logo, and the collection it lives in. */
// llmlint: ignore[code_lands_in_the_domain_that_owns_it] Workspace tooling that routes each CV logo source to its owning app must name those owners.
export const logoOwners: readonly LogoOwner[] = [
  {
    kind: "university",
    collection: "universities",
    field: "logo_base64",
    owner: "apps/courses",
  },
  {
    kind: "award",
    collection: "awards",
    field: "logo_svg_text",
    owner: "apps/awards",
  },
  {
    kind: "research category",
    collection: "research.categories",
    field: "logo_svg_text",
    owner: "apps/research",
  },
];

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
