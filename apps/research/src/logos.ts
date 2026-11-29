import type { OptimizedImage } from "@site/design-system";
import logoInsiderTrading from "./assets/optimized/logo-insider-trading";
import logoOptions from "./assets/optimized/logo-options";
import logoPortfolioAnalysis from "./assets/optimized/logo-portfolio-analysis";
import logoShortSales from "./assets/optimized/logo-short-sales";
import logoVolatility from "./assets/optimized/logo-volatility";

/**
 * Every research category's original mark, keyed by the source its declared
 * original in `assets/images.json` records: `cv:<category id>:logo_svg_text`.
 * A category card therefore draws the remote's own derivative and never the
 * SVG text the CV carries. `logos.spec.ts` holds this map to the manifest's
 * `cv:` sources and to the module generated for each.
 */
export const categoryMarks: Readonly<Record<string, OptimizedImage>> = {
  "cv:portfolio-analysis:logo_svg_text": logoPortfolioAnalysis,
  "cv:options:logo_svg_text": logoOptions,
  "cv:volatility:logo_svg_text": logoVolatility,
  "cv:insider-trading:logo_svg_text": logoInsiderTrading,
  "cv:short-sales:logo_svg_text": logoShortSales,
};
