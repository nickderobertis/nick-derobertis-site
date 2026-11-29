// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; these primitives still must be static component dependencies.
import { ResponsiveImage, SectionHeading } from "@site/design-system";
import coursesBanner from "./assets/optimized/courses-banner";

/**
 * The live site's courses banner: the route's own copy over its blackboard
 * photograph, behind a night scrim dark enough for that copy to hold AA
 * contrast whatever part of the photograph lands beneath it. It is the route's
 * copy rather than the CV's, so it stays on screen while the courses load.
 */
export function CoursesHero() {
  return (
    <div className="courses-hero">
      <ResponsiveImage
        className="courses-hero-image"
        image={coursesBanner}
        alt="Fourier series equations chalked on a blackboard"
        sizes="100vw"
        priority
      />
      <SectionHeading
        className="courses-banner"
        level={1}
        titleId="courses-heading"
        title="Courses"
        description="I've taught hundreds of students at multiple universities. Browse my courses below."
      />
    </div>
  );
}
