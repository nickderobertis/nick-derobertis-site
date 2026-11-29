import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ElementHandle, Page, Response } from "@playwright/test";
import { parseImageManifest } from "@site/image-manifest";
import { JSDOM } from "jsdom";
import { z } from "zod";

// llmlint: ignore-file[code_lands_in_the_domain_that_owns_it] Image
// provenance is a property of the composed page, judged where the shell
// composes every route and pane: the home-cards card-hero and home-contact
// glow exemptions are scoped to those panes' rendered roots inside the host's
// Home, which only the host-composed document has, and the pane identities
// come from @site/e2e-harness's remote contract rather than from either pane.
// Moving an exemption into its pane would split one site-wide refusal policy
// across owners that cannot see the composed page it is judged on.

/**
 * The image-provenance checker: what a page renders as imagery, collected in
 * the browser, and the verdict on it. Every rendered image must be the bytes
 * of a derivative `just optimize-images` generated from a declared original;
 * the only decorations admitted besides are the permanent exemptions below and
 * the stand-ins a route's pending list still names.
 */

// A pending selector reaches `element.matches` in the page, so it is parsed
// as a CSS selector here, where the list is loaded, rather than failing there.
const selectorDocument = new JSDOM("").window.document;
function isSelector(selector: string) {
  try {
    selectorDocument.documentElement.matches(selector);
    return true;
  } catch {
    return false;
  }
}

const pendingSchema = z.array(
  z.strictObject({
    selector: z
      .string()
      .min(1)
      .refine(isSelector, {
        error: (issue) =>
          `${JSON.stringify(issue.input)} is not a CSS selector`,
      }),
    kind: z.enum(["gradient", "inline-svg", "external", "data-uri"]),
    resolution: z.string().min(1),
  }),
);
export type PendingEntry = z.infer<typeof pendingSchema>[number];
export type PendingKind = PendingEntry["kind"];

/** Reads one route's pending stand-ins, validated at the boundary. */
export function readPending(path: string): PendingEntry[] {
  if (!existsSync(path)) return [];
  const read = pendingSchema.safeParse(JSON.parse(readFileSync(path, "utf8")));
  if (!read.success)
    throw new Error(`${path} is invalid:\n${z.prettifyError(read.error)}`);
  return read.data;
}

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * The sha256 of every derivative and optimized SVG under an owner's
 * `src/assets/optimized/` that its `images.json` declares, derived from the
 * tree: each declared entry's module records the files it generated, and each
 * file's bytes must still hash to what it recorded.
 */
export function committedDerivativeHashes(root = "."): Set<string> {
  const hashes = new Set<string>();
  for (const parent of ["apps", "libs"])
    for (const project of readdirSync(join(root, parent))) {
      const assets = join(root, parent, project, "src/assets");
      const manifest = join(assets, "images.json");
      if (!existsSync(manifest)) continue;
      const images = parseImageManifest(
        readFileSync(manifest, "utf8"),
        manifest,
      );
      for (const { name } of images) {
        const module = readFileSync(
          join(assets, "optimized", `${name}.ts`),
          "utf8",
        );
        for (const [, file, recorded] of module.matchAll(
          // Only a basename the pipeline writes, so no record names a path
          // outside `optimized/`.
          /^\/\/ derivative ([a-z0-9]+(?:-[a-z0-9]+)*\.(?:avif|webp|jpg|png|svg)) sha256 ([0-9a-f]{64})$/gm,
        )) {
          const bytes = readFileSync(join(assets, "optimized", `${file}`));
          if (sha256(bytes) !== recorded)
            throw new Error(
              `${assets}/optimized/${file} no longer has the hash its module records; run just optimize-images`,
            );
          hashes.add(`${recorded}`);
        }
      }
    }
  return hashes;
}

/** One thing the page renders that is, or could be, imagery. */
export type Rendered =
  | {
      kind: "url";
      element: string;
      via: string;
      url: string;
      pending: string[];
    }
  | {
      kind: "gradient";
      element: string;
      via: string;
      layer: string;
      /** The `url()` layers on the same element or pseudo-element. */
      urls: string[];
      admittedAs?: string;
      /** On the `home-contact` root itself: decided by `glowsAdmitted` in checkRendered. */
      contactRoot: boolean;
      pending: string[];
    }
  | { kind: "canvas"; element: string; pending: string[] }
  | {
      kind: "inline-svg";
      element: string;
      width: number;
      height: number;
      chart: boolean;
      cardHero: boolean;
      pending: string[];
    };

export type PaneRoots = Partial<
  Record<"home-cards" | "home-contact", ElementHandle<Element>>
>;

/**
 * Collects everything the document renders as imagery: each `<img>`'s
 * `currentSrc` and `srcset`, each `<picture>` source's `srcset`, every layer
 * of each element's and its `::before`/`::after`'s computed `background-image`
 * and `content`, each icon link, every `<canvas>` and every outermost inline
 * `<svg>`. `pending` lists the selectors of the pending entries each matches.
 */
// llmlint: ignore-block[e2e_uses_accessible_selectors] This checker is a page audit that must inspect every painted element, pending selector and inline SVG for its image source, which no accessible locator can enumerate.
export async function collectRendered(
  page: Page,
  options: { pending: readonly PendingEntry[]; roots: PaneRoots },
): Promise<Rendered[]> {
  return page.evaluate(
    ({ selectors, roots }) => {
      const found: Rendered[] = [];
      const describe = (element: Element) => {
        const parts: string[] = [];
        for (
          let node: Element | null = element;
          node && node !== document.documentElement && parts.length < 4;
          node = node.parentElement
        ) {
          const id = node.id ? `#${node.id}` : "";
          const classes = [...node.classList]
            .slice(0, 2)
            .map((name) => `.${name}`)
            .join("");
          parts.unshift(`${node.tagName.toLowerCase()}${id}${classes}`);
        }
        return parts.join(" > ");
      };
      const pendingFor = (element: Element) =>
        selectors.filter((selector) => element.matches(selector));
      const absolute = (url: string) => new URL(url, document.baseURI).href;
      const srcsetUrls = (srcset: string) =>
        srcset
          .split(",")
          .map((candidate) => candidate.trim().split(/\s+/)[0] ?? "")
          .filter(Boolean)
          .map(absolute);
      // Top-level comma split: commas inside a gradient's parentheses stay.
      const layers = (value: string) => {
        const out: string[] = [];
        let depth = 0;
        let start = 0;
        for (let i = 0; i < value.length; i += 1) {
          if (value[i] === "(") depth += 1;
          else if (value[i] === ")") depth -= 1;
          else if (value[i] === "," && depth === 0) {
            out.push(value.slice(start, i).trim());
            start = i + 1;
          }
        }
        out.push(value.slice(start).trim());
        return out.filter((layer) => layer && layer !== "none");
      };
      const urlOf = (layer: string) =>
        /^url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)$/.exec(layer);
      const gradient = /^(?:repeating-)?(?:linear|radial|conic)-gradient\(/;
      // Every url() in a computed `content` value. Quoted strings — the
      // alternative text after `/`, or literal text — are matched only so a
      // "url(...)" written inside one is skipped rather than collected.
      const contentToken =
        /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|url\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^)\s]*))\s*\)/g;
      const contentUrls = (content: string) =>
        content === "none" || content === "normal"
          ? []
          : [...content.matchAll(contentToken)].flatMap((token) => {
              const url = token[1] ?? token[2] ?? token[3];
              return url === undefined
                ? []
                : [absolute(url.replace(/\\(.)/g, "$1"))];
            });
      const contactRoot = roots["home-contact"];
      const cardsRoot = roots["home-cards"];

      for (const element of document.querySelectorAll("*")) {
        const pending = pendingFor(element);
        const name = describe(element);
        if (element instanceof HTMLImageElement) {
          const urls = new Set(
            [element.currentSrc, ...srcsetUrls(element.srcset)].filter(Boolean),
          );
          for (const url of urls)
            found.push({
              kind: "url",
              element: name,
              via: "img",
              url,
              pending,
            });
        }
        if (
          element instanceof HTMLSourceElement &&
          element.parentElement instanceof HTMLPictureElement
        )
          for (const url of srcsetUrls(element.srcset))
            found.push({
              kind: "url",
              element: name,
              via: "picture source",
              url,
              pending,
            });
        if (
          element instanceof HTMLLinkElement &&
          element.relList.contains("icon")
        )
          found.push({
            kind: "url",
            element: name,
            via: "icon link",
            url: element.href,
            pending,
          });
        if (element instanceof HTMLCanvasElement)
          found.push({ kind: "canvas", element: name, pending });
        if (
          element instanceof SVGSVGElement &&
          !element.parentElement?.closest("svg")
        ) {
          const box = element.getBoundingClientRect();
          const labelledBy = element.getAttribute("aria-labelledby");
          const accessibleName =
            element.getAttribute("aria-label")?.trim() ||
            labelledBy
              ?.split(/\s+/)
              .map((id) => document.getElementById(id)?.textContent ?? "")
              .join(" ")
              .trim() ||
            element.querySelector(":scope > title")?.textContent?.trim();
          found.push({
            kind: "inline-svg",
            element: name,
            width: box.width,
            height: box.height,
            chart:
              element.dataset.graphic === "chart" &&
              element.getAttribute("role") === "img" &&
              Boolean(accessibleName),
            cardHero:
              element.dataset.iconRole === "card-hero" &&
              Boolean(cardsRoot?.contains(element)),
            pending,
          });
        }
        const pseudos: ReadonlyArray<null | "::before" | "::after"> = [
          null,
          "::before",
          "::after",
        ];
        for (const pseudo of pseudos) {
          const style = getComputedStyle(element, pseudo);
          if (pseudo && style.content === "none") continue;
          const via = pseudo ? `${pseudo} background` : "background";
          const background = layers(style.backgroundImage);
          const urls = background.flatMap((layer) => {
            const match = urlOf(layer);
            return match
              ? [absolute(match[1] ?? match[2] ?? match[3] ?? "")]
              : [];
          });
          for (const url of urls)
            found.push({ kind: "url", element: name, via, url, pending });
          const box = element.getBoundingClientRect();
          const width = pseudo ? Number.parseFloat(style.width) : box.width;
          const height = pseudo ? Number.parseFloat(style.height) : box.height;
          const rule = Math.min(width, height) <= 8;
          const skeleton = Boolean(element.closest(".remote-skeleton"));
          for (const layer of background.filter((value) =>
            gradient.test(value),
          ))
            found.push({
              kind: "gradient",
              element: name,
              via,
              layer,
              urls,
              admittedAs: skeleton
                ? "Skeleton shimmer"
                : rule
                  ? "rule at most 8 CSS px"
                  : undefined,
              contactRoot: !pseudo && element === contactRoot,
              pending,
            });
          // `content` replaces an ordinary element's rendering as well as
          // generating a pseudo-element's, and may list several images and
          // alternative text: `url(a) url(b) / "alt"`.
          for (const url of contentUrls(style.content))
            found.push({
              kind: "url",
              element: name,
              via: pseudo ? `${pseudo} content` : "content",
              url,
              pending,
            });
        }
      }
      return found;
    },
    {
      selectors: options.pending.map(({ selector }) => selector),
      roots: options.roots,
    },
  );
}
// llmlint: ignore-end[e2e_uses_accessible_selectors]

/** Records every image response a page receives, for `checkRendered`. */
export function recordImageResponses(page: Page) {
  const responses: Response[] = [];
  page.on("response", (response) => {
    const type = response.headers()["content-type"] ?? "";
    if (
      response.request().resourceType() === "image" ||
      type.startsWith("image/")
    )
      responses.push(response);
  });
  return responses;
}

/**
 * The verdict on what a route rendered: every refusal, naming the route, the
 * element and the URL, and every pending entry that no stand-in matched.
 */
export async function checkRendered(options: {
  page: Page;
  route: string;
  rendered: readonly Rendered[];
  responses: readonly Response[];
  derivatives: ReadonlySet<string>;
  pending: readonly PendingEntry[];
  /** The route whose `home-cards` and `home-contact` roots the exemptions name. */
  homeRoute: boolean;
}): Promise<string[]> {
  const { page, route, rendered, responses, derivatives, pending } = options;
  const origin = new URL(page.url()).origin;
  const failures: string[] = [];
  const used = new Set<string>();
  const bytesOf = new Map<string, Promise<string>>();
  const hashOf = (url: string) => {
    let hash = bytesOf.get(url);
    if (!hash) {
      // llmlint: ignore[boundary_inputs_validated] A failed or non-image response cannot hash to a committed derivative, so it is refused as one; the hash is the validation.
      hash = page.request
        .get(url)
        .then(async (response) => sha256(await response.body()));
      bytesOf.set(url, hash);
    }
    return hash;
  };
  const isDerivative = async (url: string) =>
    new URL(url).origin === origin && derivatives.has(await hashOf(url));
  const standIn = (item: Rendered, kind: PendingKind) => {
    const entry = pending.find(
      (candidate) =>
        candidate.kind === kind && item.pending.includes(candidate.selector),
    );
    if (entry) used.add(`${entry.kind} ${entry.selector}`);
    return Boolean(entry);
  };
  const refuse = (element: string, what: string) =>
    failures.push(`${route}: ${element}: ${what}`);
  const externalStandIns = new Set<string>();

  for (const item of rendered) {
    if (item.kind === "url") {
      const url = new URL(item.url);
      if (url.protocol === "data:") {
        if (!standIn(item, "data-uri"))
          refuse(
            item.element,
            `${item.via} is a data: URL ${item.url.slice(0, 80)}`,
          );
      } else if (url.protocol === "blob:") {
        refuse(item.element, `${item.via} is a blob: URL ${item.url}`);
      } else if (url.origin !== origin) {
        if (standIn(item, "external")) externalStandIns.add(item.url);
        else
          refuse(
            item.element,
            `${item.via} comes from another origin: ${item.url}`,
          );
      } else if (!(await isDerivative(item.url)))
        refuse(
          item.element,
          `${item.via} ${item.url} serves bytes that are not a committed derivative of a declared original`,
        );
    } else if (item.kind === "canvas") {
      refuse(item.element, "renders a <canvas>");
    } else if (item.kind === "inline-svg") {
      const icon = item.width <= 32 && item.height <= 32;
      if (item.chart || icon) continue;
      if (item.cardHero && item.width <= 80 && item.height <= 80) continue;
      if (!standIn(item, "inline-svg"))
        refuse(
          item.element,
          `renders an inline <svg> illustration (${Math.round(item.width)}x${Math.round(item.height)} CSS px)`,
        );
    }
  }

  // At most three marked card-hero icons inside the home-cards root, on Home.
  const cardHeroes = rendered.filter(
    (item) =>
      item.kind === "inline-svg" &&
      item.cardHero &&
      item.width <= 80 &&
      item.height <= 80 &&
      !(item.width <= 32 && item.height <= 32),
  );
  for (const item of cardHeroes.slice(options.homeRoute ? 3 : 0))
    if (!standIn(item, "inline-svg"))
      refuse(
        item.element,
        "is a card-hero icon beyond the three Home admits, or off Home",
      );

  // The contact pane's decorative glows: at most two radial-gradient() layers
  // on the home-contact root itself, on Home, and no other gradient there.
  // The Home journey collects once per carousel slide, so one glow is seen
  // once per pass; it is still one layer, however often it was collected.
  const glows = [
    ...new Map(
      rendered
        .filter(
          (item): item is Extract<Rendered, { kind: "gradient" }> =>
            item.kind === "gradient" && item.contactRoot,
        )
        .map((item) => [`${item.element} ${item.via} ${item.layer}`, item]),
    ).values(),
  ];
  const glowsAdmitted =
    options.homeRoute &&
    glows.length <= 2 &&
    glows.every(
      (item) =>
        item.kind === "gradient" && item.layer.startsWith("radial-gradient("),
    );

  for (const item of rendered) {
    if (item.kind !== "gradient" || item.admittedAs) continue;
    if (item.contactRoot && glowsAdmitted) continue;
    const scrim = await Promise.all(item.urls.map(isDerivative));
    if (scrim.some(Boolean)) continue;
    if (!standIn(item, "gradient"))
      refuse(
        item.element,
        `${item.via} has a gradient layer ${item.layer.slice(0, 80)}`,
      );
  }

  for (const response of responses) {
    const url = new URL(response.url());
    if (url.origin === origin) {
      // llmlint: ignore[boundary_inputs_validated] Bytes from a failed or non-image response cannot match a committed derivative's sha256, so the set membership below is the validation.
      if (!derivatives.has(sha256(await response.body())))
        refuse(
          "image response",
          `${response.url()} serves bytes that are not a committed derivative of a declared original`,
        );
    } else if (!externalStandIns.has(response.url()))
      refuse("image response", `${response.url()} comes from another origin`);
  }

  for (const entry of pending)
    if (!used.has(`${entry.kind} ${entry.selector}`))
      failures.push(
        `${route}: pending ${entry.kind} entry ${entry.selector} matches no stand-in; delete it from the route's pending list`,
      );
  return failures;
}
