import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ElementHandle, Page, Response } from "@playwright/test";
import { parseImageManifest } from "@site/image-manifest";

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
 * the only decorations admitted besides are the permanent exemptions below.
 */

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
    }
  | {
      kind: "gradient";
      element: string;
      via: string;
      layer: string;
      /** The `url()` layers on the same element or pseudo-element. */
      urls: string[];
      admittedAs?: string;
      /** On the `home-contact` root itself: decided by `contactAdmitted` in checkRendered. */
      contactRoot: boolean;
      /** That root's computed `background-color`, which an admitted fade ends on. */
      rootColor?: string;
    }
  | { kind: "canvas"; element: string }
  | {
      kind: "inline-svg";
      element: string;
      width: number;
      height: number;
      /**
       * Its box's position — inside the home-cards root for a card hero, in
       * the document otherwise — so one element collected on every carousel
       * slide is one, even where a slide's height moves the panes below it.
       */
      left: number;
      top: number;
      chart: boolean;
      cardHero: boolean;
    };

export type PaneRoots = Partial<
  Record<"home-cards" | "home-contact", ElementHandle<Element>>
>;

/**
 * Collects everything the document renders as imagery: each `<img>`'s
 * `currentSrc` and `srcset`, each `<picture>` source's `srcset`, every layer
 * of each element's and its `::before`/`::after`'s computed `background-image`
 * and `content`, each icon link, every `<canvas>` and every outermost inline
 * `<svg>`.
 */
// llmlint: ignore-block[e2e_uses_accessible_selectors] This checker is a page audit that must inspect every painted element and inline SVG for its image source, which no accessible locator can enumerate.
export async function collectRendered(
  page: Page,
  options: { roots: PaneRoots },
): Promise<Rendered[]> {
  return page.evaluate(
    ({ roots }) => {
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
          });
        if (element instanceof HTMLCanvasElement)
          found.push({ kind: "canvas", element: name });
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
            left: Math.round(
              box.left -
                (cardsRoot?.contains(element)
                  ? cardsRoot.getBoundingClientRect().left
                  : -window.scrollX),
            ),
            top: Math.round(
              box.top -
                (cardsRoot?.contains(element)
                  ? cardsRoot.getBoundingClientRect().top
                  : -window.scrollY),
            ),
            chart:
              element.dataset.graphic === "chart" &&
              element.getAttribute("role") === "img" &&
              Boolean(accessibleName),
            cardHero:
              element.dataset.iconRole === "card-hero" &&
              Boolean(cardsRoot?.contains(element)),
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
            found.push({ kind: "url", element: name, via, url });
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
              ...(!pseudo && element === contactRoot
                ? { rootColor: style.backgroundColor }
                : {}),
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
            });
        }
      }
      return found;
    },
    { roots: options.roots },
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

/** Splits a computed CSS function's arguments at its top-level commas. */
function topLevelArguments(value: string): string[] {
  const inner = value.slice(value.indexOf("(") + 1, value.lastIndexOf(")"));
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < inner.length; i += 1) {
    if (inner[i] === "(") depth += 1;
    else if (inner[i] === ")") depth -= 1;
    else if (inner[i] === "," && depth === 0) {
      out.push(inner.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(inner.slice(start).trim());
  return out;
}

/**
 * Whether a computed gradient layer is a band's fade: a top-to-bottom or
 * bottom-to-top linear-gradient() whose every stop is opaque and whose last
 * stop is the band's own `background-color`, so it only blends the page into
 * the band and paints nothing of its own.
 */
export function isFade(layer: string, rootColor: string | undefined): boolean {
  if (!layer.startsWith("linear-gradient(") || !rootColor) return false;
  const [first = "", ...rest] = topLevelArguments(layer);
  const directed = /^(?:to\s|-?[\d.]+(?:deg|turn|rad|grad)$)/.test(first);
  if (directed && !/^(?:to (?:top|bottom)|0deg|180deg)$/.test(first))
    return false;
  const stops = (directed ? rest : [first, ...rest]).map((stop) =>
    stop.replace(/(?:\s+-?[\d.]+(?:%|px))+$/, ""),
  );
  const opaque = stops.every(
    (color) =>
      color !== "transparent" &&
      !color.startsWith("rgba(") &&
      !/\/\s*(?!1\)|100%\))/.test(color),
  );
  return stops.length >= 2 && opaque && stops.at(-1) === rootColor;
}

/**
 * The verdict on what a route rendered: every refusal, naming the route, the
 * element and the URL.
 */
export async function checkRendered(options: {
  page: Page;
  route: string;
  rendered: readonly Rendered[];
  responses: readonly Response[];
  derivatives: ReadonlySet<string>;
  /** The route whose `home-cards` and `home-contact` roots the exemptions name. */
  homeRoute: boolean;
}): Promise<string[]> {
  const { page, route, rendered, responses, derivatives } = options;
  const origin = new URL(page.url()).origin;
  const failures: string[] = [];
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
  const refuse = (element: string, what: string) =>
    failures.push(`${route}: ${element}: ${what}`);

  for (const item of rendered) {
    if (item.kind === "url") {
      const url = new URL(item.url);
      if (url.protocol === "data:") {
        refuse(
          item.element,
          `${item.via} is a data: URL ${item.url.slice(0, 80)}`,
        );
      } else if (url.protocol === "blob:") {
        refuse(item.element, `${item.via} is a blob: URL ${item.url}`);
      } else if (url.origin !== origin) {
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
      refuse(
        item.element,
        `renders an inline <svg> illustration (${Math.round(item.width)}x${Math.round(item.height)} CSS px)`,
      );
    }
  }

  // At most three marked card-hero icons inside the home-cards root, on Home.
  // The Home journey collects once per carousel slide, so each hero is counted
  // once per distinct element and position in its pane, however often it was
  // collected, as the contact pane's glows are below.
  const cardHeroes = [
    ...new Map(
      rendered
        .filter(
          (item): item is Extract<Rendered, { kind: "inline-svg" }> =>
            item.kind === "inline-svg" &&
            item.cardHero &&
            item.width <= 80 &&
            item.height <= 80 &&
            !(item.width <= 32 && item.height <= 32),
        )
        .map((item) => [`${item.element}@${item.left},${item.top}`, item]),
    ).values(),
  ];
  for (const item of cardHeroes.slice(options.homeRoute ? 3 : 0))
    refuse(
      item.element,
      "is a card-hero icon beyond the three Home admits, or off Home",
    );

  // The contact pane's band, on its own root, on Home, and no other gradient
  // there: at most two radial-gradient() glows, and at most two fades, each a
  // vertical, opaque linear-gradient() that ends on the band's own solid
  // colour. The Home journey collects once per carousel slide, so one layer is
  // seen once per pass; it is still one layer, however often it was collected.
  const contactLayers = [
    ...new Map(
      rendered
        .filter(
          (item): item is Extract<Rendered, { kind: "gradient" }> =>
            item.kind === "gradient" && item.contactRoot,
        )
        .map((item) => [`${item.element} ${item.via} ${item.layer}`, item]),
    ).values(),
  ];
  const glows = contactLayers.filter((item) =>
    item.layer.startsWith("radial-gradient("),
  );
  // Every other layer is only a candidate fade until isFade proves it one.
  const fadeCandidates = contactLayers.filter((item) => !glows.includes(item));
  const contactAdmitted =
    options.homeRoute &&
    glows.length <= 2 &&
    fadeCandidates.length <= 2 &&
    fadeCandidates.every((item) => isFade(item.layer, item.rootColor));

  for (const item of rendered) {
    if (item.kind !== "gradient" || item.admittedAs) continue;
    if (item.contactRoot && contactAdmitted) continue;
    const scrim = await Promise.all(item.urls.map(isDerivative));
    if (scrim.some(Boolean)) continue;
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
    } else
      refuse("image response", `${response.url()} comes from another origin`);
  }

  return failures;
}
