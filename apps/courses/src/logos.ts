import type { OptimizedImage } from "@site/design-system";
import logoUf from "./assets/optimized/logo-uf";
import logoVcu from "./assets/optimized/logo-vcu";

/**
 * Every university's logo, keyed by the source its declared original in
 * `assets/images.json` records: `cv:<university id>:logo_base64`. A course
 * pane therefore shows the remote's own derivative and never the `data:`
 * image the CV carries. `logos.spec.ts` holds this map to the manifest's
 * `cv:` sources and to the module generated for each.
 */
export const universityLogos: Readonly<Record<string, OptimizedImage>> = {
  "cv:uf:logo_base64": logoUf,
  "cv:vcu:logo_base64": logoVcu,
};

/** The logo a course's university shows, if the CV gives it one. */
export function universityLogo(
  universityId: string | null | undefined,
): OptimizedImage | undefined {
  return universityId
    ? universityLogos[`cv:${universityId}:logo_base64`]
    : undefined;
}

/** How tall a university's logo stands: the live site's 40px. */
export const universityLogoHeight = 40;

/**
 * The CSS image a logo is masked through: every derivative the pipeline wrote
 * for it, each at the resolution it has at the size the logo is drawn, so the
 * browser fetches one derivative in the best format it supports, as an
 * `<img srcset>` would.
 */
export function logoMaskImage(logo: OptimizedImage): string {
  const drawnWidth = (universityLogoHeight * logo.width) / logo.height;
  const candidates = logo.sources.flatMap(({ type, srcSet }) =>
    srcSet.split(", ").map((candidate) => {
      const [url = "", width = ""] = candidate.split(" ");
      const resolution = Number.parseInt(width, 10) / drawnWidth;
      return `url("${url}") ${resolution.toFixed(2)}x type("${type}")`;
    }),
  );
  const fallback = `url("${logo.src}") ${(logo.width / drawnWidth).toFixed(2)}x`;
  return `image-set(${[...candidates, fallback].join(", ")})`;
}
