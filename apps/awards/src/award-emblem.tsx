// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { ResponsiveImage } from "@site/design-system";
import laurel from "./assets/optimized/laurel";
import { AwardIcon, type AwardIconName } from "./award-icon";

/**
 * The wreathed mark on an award card: the live site's laurel with the award's
 * own mark centred between its branches, in a slot of at most 32x32 CSS px.
 * The mark is decoration for the card's heading, so it stays out of the
 * accessibility tree rather than reading its lettering into the card's name.
 */
export function AwardEmblem({ icon }: { icon: AwardIconName }) {
  return (
    <div className="award-emblem">
      <ResponsiveImage
        className="award-laurel"
        image={laurel}
        alt="Laurel wreath"
        sizes="200px"
      />
      <svg className="award-mark" viewBox="50 50 112 80" aria-hidden="true">
        <AwardIcon name={icon} />
      </svg>
    </div>
  );
}
