// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; these primitives still must be static component dependencies.
import {
  ActionLink,
  ResponsiveImage,
  SectionHeading,
} from "@site/design-system";
import softwareBanner from "./assets/optimized/software-banner";

/**
 * The live site's software banner: the route's own copy over its banner
 * photograph, behind a night scrim dark enough for that copy to hold AA
 * contrast whatever part of the photograph lands beneath it. It is the route's
 * copy rather than the CV's, so it stays on screen while the projects load.
 */
export function SoftwareHero() {
  return (
    <div className="software-hero">
      <ResponsiveImage
        className="software-hero-image"
        image={softwareBanner}
        alt="A laptop showing code on a desk beside a stack of books"
        sizes="100vw"
        priority
      />
      <SectionHeading
        className="software-banner"
        level={1}
        titleId="software-heading"
        title="Open-Source Software"
        description="I am a strong believer in and avid developer of open-source software, especially Python packages. View the projects here or on my Github profile."
      >
        <ActionLink
          className="software-banner-link"
          href="https://github.com/nickderobertis"
        >
          View on Github
        </ActionLink>
      </SectionHeading>
    </div>
  );
}
