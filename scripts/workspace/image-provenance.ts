import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import {
  type ImageManifestEntry,
  parseImageManifest,
} from "@site/image-manifest";
import { z } from "zod";

/**
 * What the image specs hold the tree to: every committed image is an original
 * an owner's `images.json` declares or a derivative the pipeline recorded in
 * that owner's generated module, and every declared original is imagery the
 * live site had. Both read the same declarations, so this is where they are
 * read and validated.
 */

/**
 * One `images.json` entry as the pipeline's own parser returns it. That parser
 * is the manifest's one validator, so these specs hold a declaration to
 * exactly the rules `just optimize-images` refuses it by.
 */
export type ImageEntry = ImageManifestEntry;
export type DeclaredImage = {
  /** The owner's root, relative to the workspace, such as `apps/research`. */
  owner: string;
  entry: ImageEntry;
  /** The original's path relative to the workspace. */
  original: string;
};

/** Image files by extension: the kinds a placeholder or mock could ship as. */
export const imageFile = /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i;

/** Paths under `apps/` and `libs/` whose images are captures, not site imagery. */
const captureDirectories = /(?:^|\/)(?:visual|shots|reference)\//;

export function sha256(bytes: Buffer | string) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Every owner under `root` that declares images, with each declaration validated. */
export function declaredImages(root: string): DeclaredImage[] {
  const declared: DeclaredImage[] = [];
  for (const parent of ["apps", "libs"]) {
    const directory = join(root, parent);
    if (!existsSync(directory)) continue;
    for (const project of readdirSync(directory).sort()) {
      const manifest = join(directory, project, "src/assets/images.json");
      if (!existsSync(manifest)) continue;
      const entries = parseImageManifest(
        readFileSync(manifest, "utf8"),
        relative(root, manifest),
      );
      const owner = `${parent}/${project}`;
      for (const entry of entries)
        declared.push({
          owner,
          entry,
          original: `${owner}/src/assets/${entry.original}`,
        });
    }
  }
  return declared;
}

/**
 * The derivatives the pipeline generated for each declared image, read from
 * the `// derivative <file> sha256 <hash>` lines its module records.
 */
export function recordedDerivatives(root: string, image: DeclaredImage) {
  const module = join(
    root,
    image.owner,
    "src/assets/optimized",
    `${image.entry.name}.ts`,
  );
  if (!existsSync(module)) return [];
  return readFileSync(module, "utf8")
    .split("\n")
    .flatMap((line) => {
      // A recorded file is a basename the pipeline writes into `optimized/`,
      // so a hand-edited record cannot name a path outside it.
      const match =
        /^\/\/ derivative ([a-z0-9]+(?:-[a-z0-9]+)*\.(?:avif|webp|jpg|png|svg)) sha256 ([0-9a-f]{64})$/.exec(
          line,
        );
      return match?.[1] && match[2]
        ? [
            {
              path: `${image.owner}/src/assets/optimized/${match[1]}`,
              sha256: match[2],
            },
          ]
        : [];
    });
}

/**
 * Each committed image in `files` that is neither a declared original nor a
 * derivative recorded with the hash its bytes have, as a reason naming it.
 */
export function undeclaredImages(root: string, files: readonly string[]) {
  const declared = declaredImages(root);
  const originals = new Set(declared.map(({ original }) => original));
  const derivatives = new Map<string, string>(
    declared.flatMap((image) =>
      recordedDerivatives(root, image).map(
        ({ path, sha256: hash }): [string, string] => [path, hash],
      ),
    ),
  );
  return files
    .filter(
      (file) =>
        /^(?:apps|libs)\//.test(file) &&
        imageFile.test(file) &&
        !captureDirectories.test(file),
    )
    .flatMap((file) => {
      if (originals.has(file)) return [];
      const hash = derivatives.get(file);
      if (hash === undefined)
        return [
          `${file} is neither an original an images.json declares nor a derivative just optimize-images generated`,
        ];
      // llmlint: ignore[boundary_inputs_validated] Only a file whose exact path the pipeline recorded as a validated optimized/ basename reaches this read, so it cannot leave the workspace.
      if (sha256(readFileSync(join(root, file))) !== hash)
        return [
          `${file} differs from the derivative its module records; rerun just optimize-images`,
        ];
      return [];
    });
}

const liveSiteSchema = z.strictObject({
  images: z.array(
    z.strictObject({
      source: z.string().min(1),
      sha256: z.string().regex(/^[0-9a-f]{64}$/),
      displayedBy: z.string().min(1),
    }),
  ),
});

/** The committed list of the images the live site showed, with each one's hash. */
export function liveSiteImages(path: string) {
  const read = liveSiteSchema.safeParse(JSON.parse(readFileSync(path, "utf8")));
  if (!read.success)
    throw new Error(`${path} is invalid:\n${z.prettifyError(read.error)}`);
  return new Map(read.data.images.map((image) => [image.source, image]));
}

type LogoField = "logo_base64" | "logo_svg_text";
const logoFields: readonly LogoField[] = ["logo_base64", "logo_svg_text"];

type CvLogos = {
  /** `<entity id>:<field>` to the bytes that field holds. */
  logos: Map<string, Buffer>;
  /** Every software project's `logo_url`. */
  logoUrls: Set<string>;
};

/**
 * Every logo the vendored CV data carries, found wherever an entity holds one,
 * so a re-vendor that adds university, award or category logos is admitted
 * without an edit here. An entity is named by its `id`, or by its `name` for a
 * software project, which is how the CV data keys those.
 */
export function cvLogos(codegenDirectory: string): CvLogos {
  const logos = new Map<string, Buffer>();
  const logoUrls = new Set<string>();
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (!value || typeof value !== "object") return;
    const record: Record<string, unknown> = { ...value };
    const names = [record.id, record.name].filter(
      (key): key is string => typeof key === "string",
    );
    for (const field of logoFields) {
      const held = record[field];
      if (typeof held !== "string") continue;
      const bytes = logoBytes(field, held, names[0] ?? "an unnamed entity");
      for (const name of names) logos.set(`${name}:${field}`, bytes);
    }
    if (typeof record.logo_url === "string")
      logoUrls.add(logoUrl(record.logo_url, names[0] ?? "an unnamed entity"));
    for (const child of Object.values(record)) visit(child);
  };
  for (const file of jsonFiles(codegenDirectory))
    visit(JSON.parse(readFileSync(file, "utf8")));
  return { logos, logoUrls };
}

function logoBytes(field: LogoField, held: string, entity: string) {
  if (field === "logo_svg_text") return Buffer.from(held, "utf8");
  // A base64 logo may arrive as a data URI or as the bare payload; either way
  // the payload must be base64, which Buffer.from would otherwise read past.
  const payload = held.replace(/^data:[^,]*;base64,/, "");
  if (
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      payload,
    )
  )
    throw new Error(
      `the vendored CV data's ${entity}:${field} is not base64; re-vendor the CV data`,
    );
  return Buffer.from(payload, "base64");
}

/** A CV `logo_url`, admitted as provenance only as an absolute http(s) URL. */
function logoUrl(held: string, entity: string) {
  const url = URL.canParse(held) ? new URL(held) : undefined;
  if (!url || (url.protocol !== "https:" && url.protocol !== "http:"))
    throw new Error(
      `the vendored CV data's ${entity}:logo_url ${JSON.stringify(held)} is not an http(s) URL; re-vendor the CV data`,
    );
  return held;
}

function jsonFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return jsonFiles(path);
    return entry.name.endsWith(".json") && !entry.name.endsWith(".schema.json")
      ? [path]
      : [];
  });
}

/**
 * Each declared original that is not imagery the live site had, as a reason
 * naming its entry: its file is missing, its `git:` or URL source is not in
 * the live-site list or its bytes differ from the hash recorded there, its URL
 * is no software project's `logo_url`, or its `cv:` source names no logo the
 * vendored data holds or a logo whose bytes differ.
 */
export function provenanceProblems(options: {
  root: string;
  liveSite: string;
  codegen: string;
}) {
  const live = liveSiteImages(options.liveSite);
  const cv = cvLogos(options.codegen);
  return declaredImages(options.root).flatMap(({ owner, entry, original }) => {
    const at = `${owner} ${entry.name} (${entry.source})`;
    const path = join(options.root, original);
    if (!existsSync(path)) return [`${at}: ${original} does not exist`];
    const bytes = readFileSync(path);
    const cvSource = /^cv:([^:]+):([a-z0-9_]+)$/.exec(entry.source);
    if (cvSource) {
      const [, entity, field] = cvSource;
      const held = cv.logos.get(`${entity}:${field}`);
      if (!held)
        return [
          `${at}: the vendored CV data names no ${field} logo for an entity ${entity}`,
        ];
      return held.equals(bytes)
        ? []
        : [`${at}: ${original} differs from the logo the CV data holds`];
    }
    const listed = live.get(entry.source);
    if (listed)
      return sha256(bytes) === listed.sha256
        ? []
        : [
            `${at}: ${original} has sha256 ${sha256(bytes)}, not the live site's ${listed.sha256}`,
          ];
    if (/^https:\/\//.test(entry.source) && cv.logoUrls.has(entry.source))
      return [];
    return [
      `${at}: the source is neither an image the live site showed nor a logo the vendored CV data names`,
    ];
  });
}

/**
 * Holds each row of the live-site list to the bytes it vouches for, so no
 * row's sha256 is trusted unverified: every row is the source of a declared
 * original whose committed file hashes to it, and a `git:<rev>:<path>` row's
 * hash is also recomputed from that blob in the repository's own history.
 */
export function liveSiteLedgerProblems(options: {
  root: string;
  liveSite: string;
}) {
  const declared = declaredImages(options.root);
  return [...liveSiteImages(options.liveSite).values()].flatMap((row) => {
    const at = `live-site row ${row.source}`;
    const problems: string[] = [];
    const originals = declared.filter(
      ({ entry }) => entry.source === row.source,
    );
    if (originals.length === 0)
      problems.push(`${at}: no images.json entry declares an original from it`);
    for (const { original } of originals) {
      const path = join(options.root, original);
      const hash = existsSync(path) ? sha256(readFileSync(path)) : "missing";
      if (hash !== row.sha256)
        problems.push(
          `${at}: the committed ${original} has sha256 ${hash}, not the recorded ${row.sha256}`,
        );
    }
    const git = /^git:([^:]+):(.+)$/.exec(row.source);
    // llmlint: ignore[contracts_have_one_source_or_a_drift_gate] A URL row's bytes were fetched once when recorded; this offline spec cannot fetch them again, so such a row is verified only against the committed original above.
    if (!git) return problems;
    const [, revision, blobPath] = git;
    let blob: Buffer | undefined;
    try {
      blob = execFileSync(
        "git",
        ["cat-file", "blob", `${revision}:${blobPath}`],
        {
          cwd: options.root,
          stdio: ["ignore", "pipe", "ignore"],
          maxBuffer: 64 * 1024 * 1024,
        },
      );
    } catch {
      problems.push(`${at}: the repository's history holds no such blob`);
    }
    if (blob && sha256(blob) !== row.sha256)
      problems.push(
        `${at}: the blob in history has sha256 ${sha256(blob)}, not the recorded ${row.sha256}`,
      );
    return problems;
  });
}
