// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; these primitives still must be static component dependencies.
import { Icon, isIconClass, ResponsiveImage } from "@site/design-system";
import type { CSSProperties } from "react";
import laurel from "./assets/optimized/laurel";
import { awardMarks } from "./logos";

/**
 * The wreathed mark on an award card, as the live site drew it: the laurel,
 * with the award's own mark between its branches — its original SVG where the
 * CV carries one, and its Font Awesome glyph where the CV names one, both in
 * the card's text colour. An award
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
          // The award's own derivative, drawn as a mask in the emblem's one
          // mark colour, beside its glyph: its shape exactly as recovered,
          // painted solid like every other mark.
          <span
            className="award-logo"
            role="img"
            aria-label={`${awardTitle} logo`}
            style={
              // React types `style` without custom properties; the mask reads
              // this one knob.
              {
                "--mark-image": `url("${mark.src}")`,
                aspectRatio: `${mark.width} / ${mark.height}`,
              } as CSSProperties
            }
          />
        ) : null}
        {iconClass && isIconClass(iconClass) ? (
          <Icon name={iconClass} className="award-glyph" />
        ) : null}
      </div>
    </div>
  );
}
