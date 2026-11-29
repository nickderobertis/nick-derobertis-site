import type { homeContent } from "@site/data-access-home";
import type { OptimizedImage } from "@site/design-system";
import dataScienceBanner from "./assets/optimized/data-science-banner";
import financeResearchBanner from "./assets/optimized/finance-research-banner";
import softwareEngineeringBanner from "./assets/optimized/software-engineering-banner";
import teachingBanner from "./assets/optimized/teaching-banner";

type BannerName = (typeof homeContent.carousel)[number]["image"];

/** The banner each featured story names, as this pane's images.json declares it. */
export const banners: Readonly<Record<BannerName, OptimizedImage>> = {
  "software-engineering-banner": softwareEngineeringBanner,
  "finance-research-banner": financeResearchBanner,
  "data-science-banner": dataScienceBanner,
  "teaching-banner": teachingBanner,
};
