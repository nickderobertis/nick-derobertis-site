import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { primitiveClasses } from "@site/design-system/classes";
import {
  designTokens,
  onDarkTokens,
  paletteTokens,
  radiusTokens,
  typeTokens,
} from "@site/design-system/tokens";
import {
  type ContactSources,
  privacyProblemsIn,
  type RefusedValues,
  readPageSnapshot,
  refusedContactValues,
} from "./contact-privacy.ts";
import { type RemoteName, remoteContract } from "./site-contract.ts";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] Each remote registers these journeys on its own existing e2e target, which depends on the production prerender, so every document below is the deployed artifact rather than a development server.
// llmlint: ignore-file[expensive_tests_stay_behind_their_own_edge] These checks are registered by each remote's own e2e target for that remote's standalone document alone, so a change to one remote reruns only that remote's checks; the shell calls only the page readers here, for the host-composed routes it owns.

// The shared look's checks, read off a page the browser rendered: AA text
// contrast through axe, the contact rule through the privacy audit, and each
// design-system primitive's styles against the refreshed tokens. The shell
// runs them over its host-composed routes; standaloneLookTests runs them over
// one remote's own deployed document from that remote's e2e target.

/**
 * A selector axe skips, with why. The harness holds none: each owner of a
 * pre-existing failure passes its own, so a remote's exception stays in that
 * remote's suite and in the suite of the host that composes it.
 */
export interface ContrastExclusion {
  selector: string;
  why: string;
}

/** The two widths every contrast and contact check is read at. */
export const lookViewports: ReadonlyArray<{
  name: string;
  width: number;
  height: number;
}> = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 375, height: 812 },
];

/** Every element axe's WCAG AA colour-contrast rule refuses on the page. */
export async function contrastViolations(
  page: Page,
  exclusions: readonly ContrastExclusion[] = [],
): Promise<{ target: string; failure: string | undefined }[]> {
  let axe = new AxeBuilder({ page })
    .withTags(["wcag2aa"])
    .withRules(["color-contrast"]);
  for (const { selector } of exclusions) axe = axe.exclude(selector);
  const { violations } = await axe.analyze();
  return violations.flatMap(({ nodes }) =>
    nodes.map(({ target, failureSummary }) => ({
      target: target.join(" "),
      failure: failureSummary?.split("\n").at(-1)?.trim(),
    })),
  );
}

/**
 * Everything on the page that refuses the site's contact rule, read off the
 * page the browser rendered; `privacyProblemsIn` says what refuses it.
 */
export async function privacyProblems(
  page: Page,
  refused: RefusedValues,
): Promise<string[]> {
  // llmlint: ignore[tests_mirror_real_usage] A `tel:` or map href and an attribute value are refused exactly because a visitor never sees them as text, so no user-facing locator can read them; this reads them off the real rendered page.
  return privacyProblemsIn(await page.evaluate(readPageSnapshot), refused);
}

const {
  PageShell,
  SectionHeading,
  SectionTitle,
  Card,
  ActionLink,
  Skeleton,
  PaneState,
} = primitiveClasses;

/**
 * The elements a primitive or the header renders, by the class it publishes.
 * Each primitive's class is the one @site/design-system renders it with; the
 * header's are the layout's, which this shared library cannot import, so the
 * shell's journey asserts each finds every header link a visitor can reach.
 */
const painted: Readonly<Record<string, string>> = {
  header: ".site-header",
  "nav link": ".site-header .nav-link",
  "contact link": ".site-header .contact-link",
  PageShell: `.${PageShell}`,
  SectionHeading: `.${SectionHeading}`,
  "SectionHeading title": `.${SectionHeading} > .${SectionTitle}`,
  Card: `.${Card}`,
  ActionLink: `.${ActionLink}`,
  Skeleton: `.${Skeleton}`,
  PaneState: `.${PaneState}`,
};

const colourTokens = [
  ...Object.keys(paletteTokens),
  ...Object.keys(onDarkTokens),
];
const fontTokens = ["--font-sans", "--font-serif"];
const sizeTokens = Object.keys(typeTokens).filter((name) =>
  name.startsWith("--step-"),
);

/** One element painted with a value no refreshed token holds. */
export type Finding = { primitive: string; problem: string };

// llmlint: ignore-block[e2e_uses_accessible_selectors,tests_mirror_real_usage] What is asserted is each primitive's computed style, which has no accessible form: a visitor sees the colour, not a role. The page is still the real composed route, reached by navigation; this reads the styles every primitive's published class resolves to.
export async function offTokenStyles(page: Page): Promise<{
  tokens: Record<string, { page: string; refreshed: string }>;
  findings: Finding[];
  counts: Record<string, number>;
  unstyled: string[];
}> {
  return page.evaluate(
    ({
      painted,
      names,
      colourTokens,
      fontTokens,
      sizeTokens,
      radii,
      classes,
    }) => {
      // Every class the primitives render with is one the page's stylesheets
      // style, so a class renamed on one side only is reported here instead of
      // its primitive going unfound and so unchecked.
      const selectors: string[] = [];
      const collect = (rules: CSSRuleList) => {
        for (const rule of rules) {
          if (rule instanceof CSSStyleRule) selectors.push(rule.selectorText);
          if ("cssRules" in rule) collect((rule as CSSGroupingRule).cssRules);
        }
      };
      for (const sheet of document.styleSheets) collect(sheet.cssRules);
      const unstyled = Object.entries(classes)
        .filter(
          ([, name]) =>
            !selectors.some((selector) =>
              new RegExp(`\\.${name}(?![\\w-])`).test(selector),
            ),
        )
        .map(([primitive, name]) => `${primitive} (.${name})`);

      // Each token's resolved value, read off a probe the way an element using
      // it would compute it.
      const probe = document.createElement("div");
      document.body.append(probe);
      const compute = (property: string, value: string) => {
        probe.style.setProperty(property, value);
        const computed = getComputedStyle(probe).getPropertyValue(property);
        probe.style.removeProperty(property);
        return computed;
      };
      const resolve = (property: string, token: string) =>
        compute(property, `var(${token})`);
      // A token's value as the page resolves it beside the refreshed value
      // resolved the same way: the stylesheet is minified, so its text is not
      // what is compared.
      const propertyOf = (token: string) =>
        token.startsWith("--font")
          ? "font-family"
          : token.startsWith("--step")
            ? "font-size"
            : token.startsWith("--radius")
              ? "border-top-left-radius"
              : token.startsWith("--shadow")
                ? "box-shadow"
                : token === "--space"
                  ? "padding-left"
                  : "color";
      const tokens = Object.fromEntries(
        Object.entries(names).map(([token, expected]) => {
          const property = propertyOf(token);
          return [
            token,
            {
              page: resolve(property, token),
              refreshed: compute(property, expected),
            },
          ];
        }),
      );
      const colours = new Set(colourTokens.map((t) => resolve("color", t)));
      const fonts = new Set(fontTokens.map((t) => resolve("font-family", t)));
      const sizes = new Set(sizeTokens.map((t) => resolve("font-size", t)));
      const corners = new Set(
        radii.map((t) => resolve("border-top-left-radius", t)),
      );
      probe.remove();
      const clear = "rgba(0, 0, 0, 0)";
      // A translucent fill is a scrim over imagery, admitted when its colour
      // is a token's at some opacity.
      const rgbOf = (colour: string) => {
        const legacy = /^rgba?\((\d+), (\d+), (\d+)/.exec(colour);
        if (legacy) return legacy.slice(1).join(",");
        const srgb = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(colour);
        return srgb
          ? srgb
              .slice(1)
              .map((channel) => Math.round(Number(channel) * 255))
              .join(",")
          : "";
      };
      const scrims = new Set(
        [...colours].map(rgbOf).filter((rgb) => rgb !== ""),
      );

      const findings: { primitive: string; problem: string }[] = [];
      const counts: Record<string, number> = {};
      for (const [primitive, selector] of Object.entries(painted)) {
        const elements = [...document.querySelectorAll(selector)];
        counts[primitive] = elements.length;
        for (const element of elements) {
          const style = getComputedStyle(element);
          const where = `${primitive} ${element.tagName.toLowerCase()}.${[...element.classList].join(".")}`;
          const off = (what: string, value: string) =>
            findings.push({ primitive, problem: `${where}: ${what} ${value}` });
          if (!fonts.has(style.fontFamily))
            off("font family", style.fontFamily);
          if (!primitive.endsWith("title") && !sizes.has(style.fontSize))
            off("font size", style.fontSize);
          if (!colours.has(style.color)) off("text colour", style.color);
          const fill = style.backgroundColor;
          if (fill !== clear && !colours.has(fill) && !scrims.has(rgbOf(fill)))
            off("background colour", fill);
          // A corner is only seen where the element paints a fill or a border,
          // and a band bled to both edges of the viewport has none to round.
          const bordered =
            Number.parseFloat(style.borderTopWidth) > 0 &&
            style.borderTopStyle !== "none";
          const box = element.getBoundingClientRect();
          const band =
            box.left <= 0 && box.right >= document.documentElement.clientWidth;
          if (
            (fill !== clear || bordered) &&
            !band &&
            !corners.has(style.borderTopLeftRadius) &&
            primitive !== "header"
          )
            off("corner radius", style.borderTopLeftRadius);
        }
      }
      return { tokens, findings, counts, unstyled };
    },
    {
      painted,
      classes: primitiveClasses,
      names: designTokens,
      colourTokens,
      fontTokens,
      sizeTokens,
      radii: Object.keys(radiusTokens),
    },
  );
}
// llmlint: ignore-end[e2e_uses_accessible_selectors,tests_mirror_real_usage]

export interface StandaloneLookOptions {
  /** Where the site's contact details are recorded, as the caller owns them. */
  contactSources: ContactSources;
  /** The pre-existing contrast failures the caller's own page carries. */
  contrastExclusions?: readonly ContrastExclusion[];
}

/**
 * Registers the shared-look journeys over one remote's own deployed standalone
 * document: AA text contrast and no phone number or postal address at each of
 * {@link lookViewports}, and every design-system primitive it renders painted
 * with the refreshed tokens. The document carries no shell header, so the
 * header's own checks stay with the shell's host-composed routes.
 */
// llmlint: ignore[changed_behavior_has_e2e] The tokens and the contact rule are the same in every state a remote renders: this reads its default document, and the shell's journeys already cover the error state for contrast and the shared-look token journey the empty and loading states, so repeating each check per state adds browser time and catches nothing new.
export function standaloneLookTests(
  name: RemoteName,
  { contactSources, contrastExclusions = [] }: StandaloneLookOptions,
): void {
  const remote = remoteContract(name);
  const open = async (page: Page) => {
    await page.goto(remote.standalone, { waitUntil: "networkidle" });
    await expect(
      page.getByRole(remote.role, { name: remote.name }).first(),
    ).toBeVisible();
  };
  const refused = refusedContactValues(contactSources, process.cwd());

  for (const viewport of lookViewports) {
    test(`its standalone document holds AA text contrast at ${viewport.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await open(page);
      expect(await contrastViolations(page, contrastExclusions)).toEqual([]);
    });

    // llmlint: ignore[changed_behavior_has_e2e] A standalone remote document renders no site header or footer, so it has no header or footer contact links to hold to Email, LinkedIn and GitHub: this test asserts that absence, and the exact-link check runs where those links render, in apps/shell/e2e/contact-privacy over all five host-composed routes.
    test(`its standalone document renders no phone or address at ${viewport.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await open(page);
      await expect(page.getByRole("banner")).toHaveCount(0);
      await expect(page.getByRole("contentinfo")).toHaveCount(0);
      expect(await privacyProblems(page, refused)).toEqual([]);
    });
  }

  test("its standalone document paints its primitives with the refreshed tokens", async ({
    page,
  }) => {
    await open(page);
    const { tokens, findings, unstyled } = await offTokenStyles(page);
    for (const [token, { page: resolved, refreshed }] of Object.entries(tokens))
      expect(resolved, token).toBe(refreshed);
    expect(Object.keys(tokens)).toEqual(Object.keys(designTokens));
    expect(unstyled).toEqual([]);
    expect(findings.map(({ problem }) => problem)).toEqual([]);
  });
}
