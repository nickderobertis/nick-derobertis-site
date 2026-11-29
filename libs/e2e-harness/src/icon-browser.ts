import { expect, type Locator, type Page } from "@playwright/test";
import { mappedGlyphNames } from "@site/design-system/icon-glyphs";
import sharp from "sharp";
import { parseCssColor, type Rgba } from "./contrast.ts";
import {
  iconFillProblems,
  iconGlyphProblems,
  iconSizeProblems,
  type PaintStats,
  paintStats,
  type RenderedIcon,
} from "./icons.ts";

// llmlint: ignore-file[e2e_uses_accessible_selectors] An icon is decoration with no accessible role of its own, so this audit finds every rendered icon by the `data-icon` attribute `Icon` writes; the journeys still reach the cards, links and headings around them by role and name.

/**
 * Every `svg[data-icon]` inside `root` (the whole document when omitted), as
 * the page rendered it: its glyph, its box, its path's computed fill, the
 * opacity it inherits and the opaque colour behind it.
 */
export async function collectIcons(
  page: Page,
  root?: Locator,
): Promise<RenderedIcon[]> {
  const scope = root ?? page.locator("body");
  return scope.evaluate((element) => {
    const parse = (value: string): [number, number, number, number] => {
      const match =
        /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?/.exec(
          value,
        );
      return match
        ? [
            Number(match[1]),
            Number(match[2]),
            Number(match[3]),
            match[4] === undefined ? 1 : Number(match[4]),
          ]
        : [0, 0, 0, 0];
    };
    const background = (node: Element) => {
      // Composite every painted ancestor's background, nearest first, until an
      // opaque one is reached; the page's own canvas is white beneath all.
      const layers: [number, number, number, number][] = [];
      for (let at: Element | null = node; at; at = at.parentElement) {
        const colour = parse(getComputedStyle(at).backgroundColor);
        if (colour[3] > 0) layers.push(colour);
        if (colour[3] >= 1) break;
      }
      let result: [number, number, number] = [255, 255, 255];
      for (const [red, green, blue, alpha] of layers.reverse())
        result = [
          red * alpha + result[0] * (1 - alpha),
          green * alpha + result[1] * (1 - alpha),
          blue * alpha + result[2] * (1 - alpha),
        ];
      return `rgb(${result.map(Math.round).join(", ")})`;
    };
    const where = (node: Element) => {
      const labelled = node.closest(
        "[aria-label], [aria-labelledby], h1, h2, h3, h4, h5, a, li, legend",
      );
      if (!labelled) return node.tagName.toLowerCase();
      const by = labelled.getAttribute("aria-labelledby");
      const name =
        labelled.getAttribute("aria-label") ??
        (by ? document.getElementById(by)?.textContent : undefined) ??
        labelled.textContent;
      return `${labelled.tagName.toLowerCase()} "${(name ?? "").trim().replace(/\s+/g, " ").slice(0, 60)}"`;
    };
    return [...element.querySelectorAll("svg[data-icon]")].map((svg) => {
      const box = svg.getBoundingClientRect();
      let opacity = 1;
      for (let at: Element | null = svg; at; at = at.parentElement)
        opacity *= Number(getComputedStyle(at).opacity);
      const path = svg.querySelector("path") ?? svg;
      return {
        where: where(svg),
        glyph: svg.getAttribute("data-icon") ?? "",
        iconClass: svg.getAttribute("data-icon-class") ?? "",
        role: svg.getAttribute("data-icon-role"),
        width: box.width,
        height: box.height,
        fill: getComputedStyle(path).fill,
        opacity,
        background: background(svg),
      };
    });
  });
}

/**
 * Holds every icon rendered inside `root` to the committed mapping, its size
 * limit and an opaque fill that reads at 3:1, and returns them for the
 * journey's own assertions and report.
 */
export async function expectIconsAudited(
  page: Page,
  root?: Locator,
): Promise<RenderedIcon[]> {
  const icons = await collectIcons(page, root);
  expect(iconGlyphProblems(icons, mappedGlyphNames)).toEqual([]);
  expect(iconSizeProblems(icons)).toEqual([]);
  expect(iconFillProblems(icons)).toEqual([]);
  return icons;
}

/**
 * Expects exactly one icon of `glyph` inside `root`, drawn within its size
 * limit in one opaque colour that reads at 3:1 against its surface.
 */
export async function expectIcon(
  page: Page,
  root: Locator,
  glyph: string,
): Promise<RenderedIcon> {
  await expect(root.locator(`svg[data-icon="${glyph}"]`)).toHaveCount(1);
  const icons = (await expectIconsAudited(page, root)).filter(
    (icon) => icon.glyph === glyph,
  );
  const [icon] = icons;
  if (!icon) throw new Error(`no ${glyph} icon inside the given root`);
  return icon;
}

/** The colour CSS computes for `property` on `element`, as RGBA. */
export async function computedColour(
  element: Locator,
  property: "color" | "backgroundColor",
): Promise<Rgba> {
  return parseCssColor(
    await element.evaluate(
      (node, name) => getComputedStyle(node)[name],
      property,
    ),
  );
}

/**
 * The pixels inside an element's box, read against the colour behind it:
 * what is painted, how much of its own extent it covers, and its core colour.
 */
export async function measurePaint(
  element: Locator,
  background: Rgba,
): Promise<PaintStats> {
  const png = await element.screenshot({ animations: "disabled" });
  const { data, info } = await sharp(png)
    .raw()
    .toBuffer({ resolveWithObject: true });
  return paintStats(data, info.width, info.height, info.channels, background);
}
