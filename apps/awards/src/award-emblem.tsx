// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; these primitives still must be static component dependencies.
import { Icon, isIconClass, ResponsiveImage } from "@site/design-system";
import laurel from "./assets/optimized/laurel";
import { awardMarks } from "./logos";

/**
 * The wreathed mark on an award card, as the live site drew it: the laurel,
 * with the award's own mark between its branches — its original SVG where the
 * CV carries one, and its Font Awesome glyph where the CV names one. An award
 * the CV gives neither shows the laurel alone, as it did on the live site.
 */
export function AwardEmblem({
  awardTitle,
  iconClass,
  logoSource,
}: {
  awardTitle: string;
  iconClass?: string;
  logoSource?: string;
}) {
  const mark = logoSource ? awardMarks[logoSource] : undefined;
  return (
    <div className="award-emblem">
      <ResponsiveImage
        className="award-laurel"
        image={laurel}
        alt="Laurel wreath"
        sizes="200px"
      />
      <div className="award-marks">
        {mark ? (
          <ResponsiveImage
            className="award-logo"
            image={mark}
            alt={`${awardTitle} logo`}
            sizes="4rem"
          />
        ) : null}
        {iconClass && isIconClass(iconClass) ? (
          <Icon name={iconClass} className="award-glyph" />
        ) : null}
      </div>
    </div>
  );
}
