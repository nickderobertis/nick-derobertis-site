import { expect, type Page, test } from "@playwright/test";
import {
  designTokens,
  onDarkTokens,
  paletteTokens,
  radiusTokens,
  typeTokens,
} from "@site/design-system/tokens";
import { remoteContract, siteRoutes } from "@site/e2e-harness";
import { routeErrorViews, standaloneRemotes } from "./render-paths";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design (CLAUDE.md, Journeys): `shell:e2e` depends on `shell:prerender`, so
// each route below is the composed production artifact a visitor receives.

// The refreshed look is set once, in @site/design-system, and every route's
// header and design-system primitives paint it: each resolves its font, base
// size, text and background colours and corner radius to a refreshed token's
// value, so a remote painting one with its own value fails here, and so does a
// token left at the value it had before the refresh.

/** The elements a primitive or the header renders, by the class it publishes. */
const painted: Readonly<Record<string, string>> = {
  header: ".site-header",
  "header link": ".site-header :is(.nav-link, .contact-link)",
  PageShell: ".pane",
  SectionHeading: ".section-heading",
  "SectionHeading title": ".section-heading > .section-title",
  Card: ".card",
  ActionLink: ".action",
  Skeleton: ".remote-skeleton",
  PaneState: ".pane-state",
};

const colourTokens = [
  ...Object.keys(paletteTokens),
  ...Object.keys(onDarkTokens),
];
const fontTokens = ["--font-sans", "--font-serif"];
const sizeTokens = Object.keys(typeTokens).filter((name) =>
  name.startsWith("--step-"),
);

type Finding = { primitive: string; problem: string };

// llmlint: ignore-block[e2e_uses_accessible_selectors,tests_mirror_real_usage] What is asserted is each primitive's computed style, which has no accessible form: a visitor sees the colour, not a role. The page is still the real composed route, reached by navigation; this reads the styles every primitive's published class resolves to.
async function offTokenStyles(page: Page): Promise<{
  tokens: Record<string, { page: string; refreshed: string }>;
  findings: Finding[];
  counts: Record<string, number>;
}> {
  return page.evaluate(
    ({ painted, names, colourTokens, fontTokens, sizeTokens, radii }) => {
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
      return { tokens, findings, counts };
    },
    {
      painted,
      names: designTokens,
      colourTokens,
      fontTokens,
      sizeTokens,
      radii: Object.keys(radiusTokens),
    },
  );
}
// llmlint: ignore-end[e2e_uses_accessible_selectors,tests_mirror_real_usage]

const routes = siteRoutes().map((route) => {
  const remote = remoteContract(route.path === "" ? "home" : route.path);
  return {
    ...route,
    states: [
      { name: "happy", query: "" },
      ...(route.emptyView
        ? [{ name: "empty", query: `?${route.emptyView.query}` }]
        : []),
      ...(remote.loadingQuery
        ? [{ name: "loading", query: `?${remote.loadingQuery}` }]
        : []),
      { name: "error", query: `?${routeErrorViews[route.path].query}` },
    ],
  };
});

for (const route of routes)
  for (const state of route.states)
    test(`/${route.path} (${state.name}) paints its header and primitives with the refreshed tokens`, async ({
      page,
    }) => {
      await page.goto(`${route.path}${state.query}`, {
        waitUntil: "networkidle",
      });
      await expect(page.getByRole("banner")).toBeVisible();
      if (state.name === "happy")
        await expect(
          page.getByRole("heading", { name: route.heading }).first(),
        ).toBeVisible();
      if (state.name === "error")
        await expect(
          page.getByText(routeErrorViews[route.path].text).first(),
        ).toBeVisible();
      const { tokens, findings, counts } = await offTokenStyles(page);
      for (const [token, { page: resolved, refreshed }] of Object.entries(
        tokens,
      ))
        expect(resolved, token).toBe(refreshed);
      expect(Object.keys(tokens)).toEqual(Object.keys(designTokens));
      expect(counts.header).toBe(1);
      expect(counts["header link"]).toBeGreaterThan(0);
      if (state.name === "happy") expect(counts.PageShell).toBeGreaterThan(0);
      expect(findings.map(({ problem }) => problem)).toEqual([]);
    });

// Each remote's own deployed document carries no shell header, but every
// primitive it renders still resolves to the refreshed tokens.
for (const remote of standaloneRemotes())
  test(`${remote.standalone} paints its primitives with the refreshed tokens`, async ({
    page,
  }) => {
    await page.goto(remote.standalone, { waitUntil: "networkidle" });
    await expect(
      page.getByRole(remote.role, { name: remote.name }).first(),
    ).toBeVisible();
    const { tokens, findings } = await offTokenStyles(page);
    for (const [token, { page: resolved, refreshed }] of Object.entries(tokens))
      expect(resolved, token).toBe(refreshed);
    expect(Object.keys(tokens)).toEqual(Object.keys(designTokens));
    expect(findings.map(({ problem }) => problem)).toEqual([]);
  });
