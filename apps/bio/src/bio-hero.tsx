// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; these primitives still must be static component dependencies.
import { ResponsiveImage, SectionHeading } from "@site/design-system";
import storyCover from "./assets/optimized/story-cover";

/**
 * The live site's story cover behind the biography's title. The cover is a
 * busy, many-coloured pattern, so the title sits on a night scrim dark enough
 * to hold AA contrast whatever part of the pattern lands beneath it.
 */
export function BioHero() {
  return (
    <div className="bio-hero">
      <ResponsiveImage
        className="bio-hero-image"
        image={storyCover}
        alt="A mosaic of brightly coloured triangles"
        sizes="100vw"
        priority
      />
      <SectionHeading
        className="bio-banner"
        level={1}
        titleId="bio-heading"
        title="Optimizing Life"
      />
    </div>
  );
}
