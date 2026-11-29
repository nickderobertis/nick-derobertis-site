import type { OptimizedImage } from "@site/design-system";
import logoUf from "./assets/optimized/logo-uf";
import logoVcu from "./assets/optimized/logo-vcu";

/**
 * Every university's logo, keyed by the source its declared original in
 * `assets/images.json` records: `cv:<university id>:logo_base64`. A course
 * pane therefore shows the remote's own derivative and never the `data:`
 * image the CV carries. `logos.spec.ts` holds this map, the manifest and the
 * vendored CV data to one another.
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
