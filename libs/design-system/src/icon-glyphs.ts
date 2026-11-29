import type { IconDefinition } from "@fortawesome/fontawesome-common-types";
import {
  faBitcoin,
  faEthereum,
  faGithub,
  faLinkedin,
} from "@fortawesome/free-brands-svg-icons";
import {
  faBook,
  faBrain,
  faBuilding,
  faBuildingColumns,
  faBullhorn,
  faChartBar,
  faCircleCheck,
  faCircleExclamation,
  faCircleInfo,
  faDroplet,
  faEarthAmericas,
  faEnvelope,
  faExclamation,
  faFaceSmile,
  faFilter,
  faGavel,
  faGears,
  faGraduationCap,
  faHandHoldingDollar,
  faHandshake,
  faLightbulb,
  faListCheck,
  faMagnifyingGlassDollar,
  faMicrochip,
  faMoneyBill1,
  faMoneyCheckDollar,
  faPencil,
  faRecycle,
  faRightLeft,
} from "@fortawesome/free-solid-svg-icons";

/** One row of the table: the glyph a class renders, and why, when it is not that class's own. */
export interface IconGlyph {
  readonly glyph: IconDefinition;
  /** Present exactly when `glyph` is a substitute for the class's own icon. */
  readonly substitute?: string;
}

const regularToSolid =
  "a regular-style (outline) class; every icon on the site renders filled, so it takes the solid glyph of the same icon";

/**
 * The one table from a Font Awesome class string to the glyph `Icon` draws:
 * every class the vendored CV data names and every class the site's own code
 * passes. The CV data and the live site wrote Font Awesome 5 names, and several
 * were renamed in later majors, so each such row maps to the current free
 * glyph of the same icon and says so. Every glyph comes from
 * `@fortawesome/free-solid-svg-icons` or `@fortawesome/free-brands-svg-icons`,
 * imported by name so only these ship.
 *
 * There is no fallback row: a class missing here is a type error where site
 * code names it, and `icon-glyphs.spec.ts` fails where the CV data names it.
 */
// llmlint: ignore-block[code_lands_in_the_domain_that_owns_it] The design system owns icon rendering, and one table of the glyphs actually used keeps the shipped icon set to exactly those glyphs.
export const iconGlyphs = {
  // Named by the site's own code: the header, footer and contact pane.
  "fas fa-envelope": { glyph: faEnvelope },
  "fab fa-linkedin": { glyph: faLinkedin },
  "fab fa-github": { glyph: faGithub },
  // Course evaluations.
  "fas fa-tasks": {
    glyph: faListCheck,
    substitute: "Font Awesome 6 renamed fa-tasks to list-check",
  },
  // Software cards: the stand-in for a project with no logo, and the docs link.
  "fas fa-microchip": { glyph: faMicrochip },
  "fas fa-book": { glyph: faBook },
  // Home's feature cards.
  "fas fa-cogs": {
    glyph: faGears,
    substitute: "Font Awesome 6 renamed fa-cogs to gears",
  },
  "fas fa-graduation-cap": { glyph: faGraduationCap },
  "fas fa-chart-bar": { glyph: faChartBar },
  // The timeline: its filter control and its employment rows.
  "fas fa-filter": { glyph: faFilter },
  "far fa-building": { glyph: faBuilding, substitute: regularToSolid },
  // The story page's four headings.
  "far fa-lightbulb": { glyph: faLightbulb, substitute: regularToSolid },
  "fas fa-recycle": { glyph: faRecycle },
  "fas fa-exclamation-triangle": {
    glyph: faCircleExclamation,
    substitute:
      "the warning triangle (triangle-exclamation) is the glyph no view may render, so 'The Problem' heading takes circle-exclamation, solid in the heading's colour",
  },
  "far fa-check-circle": {
    glyph: faCircleCheck,
    substitute: `Font Awesome 6 renamed fa-check-circle to circle-check; and ${regularToSolid}`,
  },
  // The skills pane's info marker.
  "fas fa-info-circle": {
    glyph: faCircleInfo,
    substitute: "Font Awesome 6 renamed fa-info-circle to circle-info",
  },
  // Named by the vendored CV data: award and research-category icons.
  "fas fa-pencil-alt": {
    glyph: faPencil,
    substitute: "Font Awesome 6 renamed fa-pencil-alt to pencil",
  },
  "fab fa-ethereum": { glyph: faEthereum },
  "fab fa-bitcoin": { glyph: faBitcoin },
  "fas fa-search-dollar": {
    glyph: faMagnifyingGlassDollar,
    substitute:
      "Font Awesome 6 renamed fa-search-dollar to magnifying-glass-dollar",
  },
  "fas fa-exclamation": { glyph: faExclamation },
  "far fa-smile": {
    glyph: faFaceSmile,
    substitute: `Font Awesome 6 renamed fa-smile to face-smile; and ${regularToSolid}`,
  },
  "fas fa-hand-holding-usd": {
    glyph: faHandHoldingDollar,
    substitute:
      "Font Awesome 6 renamed fa-hand-holding-usd to hand-holding-dollar",
  },
  "fas fa-money-bill-alt": {
    glyph: faMoneyBill1,
    substitute: "Font Awesome 6 renamed fa-money-bill-alt to money-bill-1",
  },
  "fas fa-globe-americas": {
    glyph: faEarthAmericas,
    substitute: "Font Awesome 6 renamed fa-globe-americas to earth-americas",
  },
  "fas fa-brain": { glyph: faBrain },
  "fas fa-tint": {
    glyph: faDroplet,
    substitute: "Font Awesome 6 renamed fa-tint to droplet",
  },
  "fas fa-money-check-alt": {
    glyph: faMoneyCheckDollar,
    substitute:
      "Font Awesome 6 renamed fa-money-check-alt to money-check-dollar",
  },
  "fas fa-handshake": { glyph: faHandshake },
  "fas fa-university": {
    glyph: faBuildingColumns,
    substitute: "Font Awesome 6 renamed fa-university to building-columns",
  },
  "fas fa-bullhorn": { glyph: faBullhorn },
  "fas fa-gavel": { glyph: faGavel },
  "fas fa-exchange-alt": {
    glyph: faRightLeft,
    substitute: "Font Awesome 6 renamed fa-exchange-alt to right-left",
  },
} satisfies Readonly<Record<string, IconGlyph>>;
// llmlint: ignore-end[code_lands_in_the_domain_that_owns_it]

/** A class string the table maps: the only thing `Icon` accepts. */
export type IconClass = keyof typeof iconGlyphs;

/**
 * Whether a class string from data is one the table maps, so a caller holding
 * a CV value can narrow it before handing it to `Icon`.
 */
export function isIconClass(value: string): value is IconClass {
  return Object.hasOwn(iconGlyphs, value);
}

/** The glyph a mapped class renders, or `undefined` for anything else. */
export function iconGlyph(value: string): IconGlyph | undefined {
  return isIconClass(value) ? iconGlyphs[value] : undefined;
}

/** Every glyph name the table can render, which is all a rendered icon's `data-icon` may name. */
export const mappedGlyphNames: readonly string[] = [
  ...new Set(Object.values(iconGlyphs).map(({ glyph }) => glyph.iconName)),
].sort();
