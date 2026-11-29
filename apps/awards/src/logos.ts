import type { OptimizedImage } from "@site/design-system";
import logoCfa from "./assets/optimized/logo-cfa";
import logoGmat from "./assets/optimized/logo-gmat";

/**
 * Every award's own mark, keyed by the source its declared original in
 * `assets/images.json` records: `cv:<award id>:logo_svg_text`. An emblem
 * therefore shows the remote's own derivative and never the SVG text the CV
 * carries. `logos.spec.ts` holds this map and the manifest to each other.
 */
export const awardMarks: Readonly<Record<string, OptimizedImage>> = {
  "cv:graduate-management-admission-test-gmat-score:logo_svg_text": logoGmat,
  "cv:cfa-global-investment-research-challenge-global-semi-finalist:logo_svg_text":
    logoCfa,
};
