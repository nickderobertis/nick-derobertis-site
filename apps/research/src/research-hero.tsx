// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; these primitives still must be static component dependencies.
import { ResponsiveImage, SectionHeading } from "@site/design-system";
import researchBanner from "./assets/optimized/research-banner";

/**
 * The live site's research banner: the route's own copy over its library
 * photograph, behind a night scrim dark enough for that copy to hold AA
 * contrast whatever part of the photograph lands beneath it. It is the route's
 * copy rather than the CV's, so it stays on screen while the projects load.
 */
export function ResearchHero() {
  return (
    <div className="research-hero">
      <ResponsiveImage
        className="research-hero-image"
        image={researchBanner}
        alt="Shelves of books in a library"
        sizes="100vw"
        priority
      />
      <SectionHeading
        className="research-banner"
        level={1}
        titleId="research-heading"
        title="Research Works"
        description="I received a Ph.D. in Finance from the University of Florida and currently focus on market intervention, alternative assets, and behavioral finance. Find my projects here or on my CV."
      />
    </div>
  );
}
