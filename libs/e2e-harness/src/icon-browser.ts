import { expect, type Locator, type Page } from "@playwright/test";
import { mappedGlyphNames } from "@site/design-system/icon-glyphs";
import { compositeBackgrounds, parseCssColor, type Rgba } from "./contrast.ts";
import {
  iconFillProblems,
  iconGlyphProblems,
  iconSizeProblems,
  type PaintStats,
  paintStats,
  type RenderedIcon,
  solidMarkProblems,
} from "./icons.ts";

// llmlint: ignore-file[e2e_uses_accessible_selectors] An icon is decoration with no accessible role of its own, so this audit finds every rendered icon by the `data-icon` attribute `Icon` writes; the journeys still reach the cards, links and headings around them by role and name.

/**
 * Every `svg[data-icon]` inside `root` (the whole document when omitted), as
 * the page rendered it: its glyph, its box, its path's computed fill, the
 * opacity it inherits and the opaque colour its ancestors' backgrounds
 * composite to behind it.
 */
export async function collectIcons(
  page: Page,
  root?: Locator,
): Promise<RenderedIcon[]> {
  const scope = root ?? page.locator("body");
  const icons = await scope.evaluate((element) => {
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
      const backgrounds: string[] = [];
      for (let at: Element | null = svg; at; at = at.parentElement) {
        const style = getComputedStyle(at);
        opacity *= Number(style.opacity);
        backgrounds.push(style.backgroundColor);
      }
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
        backgrounds,
      };
    });
  });
  return icons.map(({ backgrounds, ...icon }) => ({
    ...icon,
    background: cssRgb(
      compositeBackgrounds(
        backgrounds.filter((fill) => fill !== "transparent").map(parseCssColor),
      ),
    ),
  }));
}

function cssRgb(colour: Rgba): string {
  return `rgb(${colour.slice(0, 3).map(Math.round).join(", ")})`;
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
 * The screenshot is decoded by the browser itself, so no image codec runs in
 * the workspace.
 */
export async function measurePaint(
  element: Locator,
  background: Rgba,
): Promise<PaintStats> {
  const png = await element.screenshot({ animations: "disabled" });
  const { data, width, height } = await element
    .page()
    .evaluate(async (encoded) => {
      const bytes = Uint8Array.from(atob(encoded), (char) =>
        char.charCodeAt(0),
      );
      const bitmap = await createImageBitmap(
        new Blob([bytes], { type: "image/png" }),
      );
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("no 2D canvas to decode the screenshot");
      context.drawImage(bitmap, 0, 0);
      const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height);
      return {
        data: [...pixels.data],
        width: bitmap.width,
        height: bitmap.height,
      };
    }, png.toString("base64"));
  return paintStats(Uint8Array.from(data), width, height, 4, background);
}

/**
 * The opaque colour behind an element: every painted ancestor's background,
 * nearest first, composited down to one opaque colour over the page's canvas.
 */
export async function opaqueBackground(element: Locator): Promise<Rgba> {
  const layers = await element.evaluate((node) => {
    const fills: string[] = [];
    for (let at = node.parentElement; at; at = at.parentElement)
      fills.push(getComputedStyle(at).backgroundColor);
    return fills;
  });
  return compositeBackgrounds(
    layers.filter((fill) => fill !== "transparent").map(parseCssColor),
  );
}

/**
 * Holds a recovered original mark — drawn as a mask of its derivative over
 * its surface's mark colour — to one solid, fully opaque colour: its painted
 * core is the mark colour itself and reads at 3:1 against the surface. Its
 * geometry is the derivative's, so no filled area is demanded of it.
 */
export async function expectSolidMark(
  mark: Locator,
  where: string,
): Promise<{ markColour: Rgba; background: Rgba }> {
  await mark.scrollIntoViewIfNeeded();
  const background = await opaqueBackground(mark);
  const markColour = await computedColour(mark, "backgroundColor");
  expect(markColour[3], `${where} mark colour is opaque`).toBe(1);
  const stats = await measurePaint(mark, background);
  expect(stats.painted, `${where} paints its mark`).toBeGreaterThan(0);
  expect(solidMarkProblems(where, stats, markColour, background)).toEqual([]);
  return { markColour, background };
}

/**
 * Proves the solid-mark check refuses a translucent and a pale version of a
 * real mark, by restyling that mark in place and restoring it after.
 */
export async function expectSolidMarkFixturesRefused(
  mark: Locator,
  where: string,
): Promise<void> {
  await mark.scrollIntoViewIfNeeded();
  const background = await opaqueBackground(mark);
  const markColour = await computedColour(mark, "backgroundColor");
  const original = (await mark.getAttribute("style")) ?? "";
  // llmlint: ignore-block[tests_mirror_real_usage] This is a negative fixture: it injects a translucent or pale state that a correct site never lets a visitor reach, and injecting it is the only way to prove the solid-colour and filled-glyph checks refuse that state.
  for (const [fixture, style] of [
    ["translucent", "opacity: 0.4"],
    ["pale", "background-color: rgb(204, 204, 204)"],
  ] satisfies ReadonlyArray<readonly [string, string]>) {
    await mark.evaluate(
      (node, css) => node.setAttribute("style", css),
      `${original}; ${style}`,
    );
    const stats = await measurePaint(mark, background);
    expect(
      solidMarkProblems(`${where} ${fixture}`, stats, markColour, background),
      `${where}: the ${fixture} fixture is refused`,
    ).toContainEqual(expect.stringContaining("pale or translucent"));
  }
  await mark.evaluate((node, css) => node.setAttribute("style", css), original);
  // llmlint: ignore-end[tests_mirror_real_usage]
}
