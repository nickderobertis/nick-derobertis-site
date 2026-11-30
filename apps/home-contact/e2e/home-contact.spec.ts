import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  composite,
  contrastRatio,
  expectIcon,
  heldDataJourneys,
  homePaneJourneys,
  paneRenderPaths,
  parseCssColor,
  privacyProblems,
  type Rgba,
  refusedContactValues,
  relativeLuminance,
  remoteContract,
  requiredContrast,
} from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design, as CLAUDE.md's Journeys section records: `home-contact:e2e` depends on
// the production prerender, and scripts/serve/serve-e2e.mjs serves those built
// bytes, so every journey here drives the bundle a visitor receives rather than
// a dev server. Splitting them into a separate e2e project would restructure
// the whole workspace.

homePaneJourneys("home-contact");

const title = "Let’s build something useful.";

// llmlint: ignore[e2e_not_mocked] Holding the pane's data unresolved is the journey's subject, because only then does a browser see the pane's skeleton: the helper delays the server's own response and changes no byte of it, so the real boundary still runs.
heldDataJourneys("home-contact", {
  url: "**/remotes/home-contact/**",
  marker: "Connect professionally",
  content: (page) => page.getByRole("heading", { name: title }),
});

// The three channels, their copy and where each leads, in the order the pane
// offers them.
const cards = [
  {
    name: "Email Send a message",
    label: "Email",
    line: "Send a message",
    href: "mailto:derobertis.nick@gmail.com",
  },
  {
    name: "LinkedIn Connect professionally",
    label: "LinkedIn",
    line: "Connect professionally",
    href: "https://www.linkedin.com/in/nickderobertis/",
  },
  {
    name: "GitHub See open-source work",
    label: "GitHub",
    line: "See open-source work",
    href: "https://github.com/nickderobertis",
  },
];

const desktop = { width: 1280, height: 800 };
const phone = { width: 375, height: 812 };
const viewports = [desktop, phone];

const contact = remoteContract("home-contact");

function pane(page: Page) {
  return page.getByRole("region", { name: title });
}

/** A design token resolved the way the page resolves it, in CSS px or colour. */
async function token(page: Page, property: string, name: string) {
  // llmlint: ignore[tests_mirror_real_usage] What a token resolves to is a computed style, which only a probe element styled with it can report.
  return page.evaluate(
    ({ property, name }) => {
      const probe = document.createElement("div");
      probe.style.setProperty(property, `var(${name})`);
      document.body.append(probe);
      const value = getComputedStyle(probe).getPropertyValue(property);
      probe.remove();
      return value;
    },
    { property, name },
  );
}

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error("expected a rendered box");
  return found;
}

/** Every computed style the design names, read off the element a visitor sees. */
async function styleOf(locator: Locator) {
  // llmlint: ignore[tests_mirror_real_usage] The design's colours, padding and layers are computed styles; the element is found by its accessible role or text.
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      backgroundColor: style.backgroundColor,
      backgroundImage: style.backgroundImage,
      backgroundSize: style.backgroundSize,
      borderStyle: style.borderTopStyle,
      borderWidth: [
        style.borderTopWidth,
        style.borderRightWidth,
        style.borderBottomWidth,
        style.borderLeftWidth,
      ],
      borderColor: style.borderTopColor,
      borderRadius: style.borderTopLeftRadius,
      boxShadow: style.boxShadow,
      padding: [
        style.paddingTop,
        style.paddingRight,
        style.paddingBottom,
        style.paddingLeft,
      ].map(Number.parseFloat),
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      fontWeight: Number(style.fontWeight),
      textAlign: style.textAlign,
    };
  });
}

/** Splits a computed value at its top-level commas: a gradient's own stay. */
function topLevel(value: string) {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (const [index, char] of [...value].entries()) {
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === "," && depth === 0) {
      out.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  out.push(value.slice(start).trim());
  return out;
}

/** A radial glow's colour and centre, as the browser computed them. */
function glow(layer: string) {
  const centre = /at (\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%/.exec(layer);
  const color = /(rgba?\([^)]*\)|color\(srgb [^)]*\))/.exec(layer);
  return {
    radial: layer.startsWith("radial-gradient("),
    x: Number(centre?.[1]),
    y: Number(centre?.[2]),
    color: parseCssColor(color?.[1] ?? "none"),
  };
}

for (const path of paneRenderPaths(contact))
  for (const viewport of viewports)
    test(`contact pane is the full-width navy band with three action cards at ${viewport.width}x${viewport.height} ${path.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto(path.url);
      const band = pane(page);
      await expect(band).toBeVisible();

      // Edge to edge, with no frame of its own.
      const bandBox = await box(band);
      // llmlint: ignore[tests_mirror_real_usage] The viewport's client width is what "full width" is measured against, and only the document reports it.
      const clientWidth = await page.evaluate(
        () => document.documentElement.clientWidth,
      );
      expect(bandBox.x).toBe(0);
      expect(bandBox.x + bandBox.width).toBe(clientWidth);
      const style = await styleOf(band);
      expect(style.borderWidth).toEqual(["0px", "0px", "0px", "0px"]);
      expect(style.borderRadius).toBe("0px");
      expect(style.boxShadow).toBe("none");

      // Variant F: --navy under two opaque fades, out of the warm grey at the
      // top and back into it at the bottom, then two radial glows held to the
      // band's solid middle: blue at the left, coral at about 22% at the right.
      expect(style.backgroundColor).toBe(await token(page, "color", "--navy"));
      const [fadeIn, fadeOut, ...glowLayers] = topLevel(style.backgroundImage);
      const warmGrey = await token(page, "color", "--warm-grey");
      expect(fadeIn?.startsWith(`linear-gradient(${warmGrey} 0%,`)).toBe(true);
      expect(
        fadeOut?.startsWith(`linear-gradient(to top, ${warmGrey} 0%,`),
      ).toBe(true);
      for (const layer of [fadeIn, fadeOut])
        expect(layer?.endsWith(`, ${style.backgroundColor} 100%)`)).toBe(true);
      const [blue, coral, ...rest] = glowLayers.map(glow);
      expect(rest).toEqual([]);
      expect(blue?.radial && coral?.radial).toBe(true);
      expect(blue?.color.slice(0, 3).map(Math.round)).toEqual([31, 111, 163]);
      expect(blue?.color[3]).toBeCloseTo(0.7, 2);
      expect(blue?.x).toBeLessThan(50);
      const coralToken = parseCssColor(await token(page, "color", "--coral"));
      expect(coral?.color.slice(0, 3).map(Math.round)).toEqual(
        coralToken.slice(0, 3),
      );
      expect(coral?.color[3]).toBeCloseTo(0.22, 2);
      expect(coral?.x).toBeGreaterThan(50);
      const fade = Math.min(Math.max(11 * 16, 0.24 * viewport.width), 18 * 16);
      const solid = `100% calc(100% - ${2 * fade}px)`;
      expect(style.backgroundSize).toBe(
        `100% ${fade}px, 100% ${fade}px, ${solid}, ${solid}`,
      );

      // Even padding, each side the fade plus 1.5–3rem of solid navy before
      // the content, and the site's --space either side.
      const [top, right, bottom, left] = style.padding;
      expect(top).toBe(bottom);
      expect(top).toBeCloseTo(
        fade + Math.min(Math.max(1.5 * 16, 0.04 * viewport.width), 3 * 16),
        1,
      );
      const space = Number.parseFloat(
        await token(page, "padding-left", "--space"),
      );
      expect(left).toBeCloseTo(space, 1);
      expect(right).toBeCloseTo(space, 1);

      // Centred, in order: eyebrow, heading, one line, the grid of cards.
      const eyebrow = band.getByText("Contact", { exact: true });
      const heading = band.getByRole("heading", { name: title });
      const line = band.getByText(
        "Reach out by email, or connect on LinkedIn and GitHub.",
        { exact: true },
      );
      const grid = band.getByRole("navigation", { name: "Contact options" });
      const order = [eyebrow, heading, line, grid];
      const boxes = await Promise.all(order.map(box));
      const centre = bandBox.x + bandBox.width / 2;
      for (const [index, part] of boxes.entries()) {
        if (index > 0)
          expect(part.y).toBeGreaterThanOrEqual(
            (boxes[index - 1]?.y ?? 0) + (boxes[index - 1]?.height ?? 0) - 1,
          );
        expect(Math.abs(part.x + part.width / 2 - centre)).toBeLessThanOrEqual(
          1,
        );
      }
      for (const text of [eyebrow, heading, line])
        expect((await styleOf(text)).textAlign).toBe("center");
      const headingStyle = await styleOf(heading);
      expect(headingStyle.fontFamily).toBe("Georgia, serif");
      expect(headingStyle.fontSize).toBe(
        await token(page, "font-size", "--step-3"),
      );
      expect(boxes[3]?.width).toBeLessThanOrEqual(900);

      // Three action-card links, in order, each a bold label, its short line
      // and a trailing arrow.
      const links = grid.getByRole("link");
      await expect(links).toHaveCount(3);
      for (const [index, card] of cards.entries()) {
        const link = links.nth(index);
        await expect(link).toHaveAccessibleName(card.name);
        await expect(link).toHaveAttribute("href", card.href);
        const label = link.getByText(card.label, { exact: true });
        expect((await styleOf(label)).fontWeight).toBeGreaterThanOrEqual(700);
        await expect(link.getByText(card.line, { exact: true })).toBeVisible();
        await expect(link).toContainText(/→$/);
        const cardStyle = await styleOf(link);
        const background = parseCssColor(cardStyle.backgroundColor);
        if (card.label === "Email")
          expect(cardStyle.backgroundColor).toBe(
            await token(page, "color", "--coral-strong"),
          );
        else {
          expect(background[3]).toBeGreaterThan(0);
          expect(background[3]).toBeLessThan(1);
          expect(cardStyle.borderStyle).toBe("solid");
          expect(Number.parseFloat(cardStyle.borderWidth[0] ?? "0")).toBe(1);
          expect(parseCssColor(cardStyle.borderColor)[3]).toBeGreaterThan(0);
        }
      }

      // A static pane: nothing to fill in, no map, no picture, no phone.
      await expect(band.getByRole("textbox")).toHaveCount(0);
      await expect(band.getByRole("button")).toHaveCount(0);
      await expect(band.getByRole("img")).toHaveCount(0);
      expect(page.frames()).toHaveLength(1);
      for (const href of await links.evaluateAll((all) =>
        all.map((link) => link.getAttribute("href") ?? ""),
      )) {
        expect(href).not.toMatch(/^tel:|maps/i);
      }
      await expect(band).not.toContainText(/\+?\d[\d\s().-]{6,}\d/);
      expect(
        await privacyProblems(
          page,
          refusedContactValues(
            {
              cvData: ["libs/data-access-core/vendor/codegen"],
              siteContent: ["libs/data-access-home/src"],
            },
            process.cwd(),
          ),
        ),
      ).toEqual([]);
    });

for (const path of paneRenderPaths(contact))
  test(`contact cards go from three columns to one around 760px ${path.name}`, async ({
    page,
  }) => {
    const grid = page
      .getByRole("navigation", { name: "Contact options" })
      .getByRole("link");
    for (const width of [1280, 800, 720, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path.url);
      const gridBox = await box(
        page.getByRole("navigation", { name: "Contact options" }),
      );
      const cardBoxes = await Promise.all(
        [0, 1, 2].map((index) => box(grid.nth(index))),
      );
      if (width >= 800)
        for (const card of cardBoxes) expect(card.y).toBe(cardBoxes[0]?.y);
      else
        for (const [index, card] of cardBoxes.entries()) {
          expect(card.width).toBeCloseTo(gridBox.width, 0);
          if (index > 0) {
            const previous = cardBoxes[index - 1];
            expect(card.y).toBeGreaterThanOrEqual(
              (previous?.y ?? 0) + (previous?.height ?? 0),
            );
          }
        }
    }
  });

// axe cannot rate text over a gradient, so each piece of the pane's text is
// rated against the pixels actually painted behind it: the text is made
// transparent, the region it occupies is captured, and the lightest and the
// darkest pixel there — the gradient and, under a translucent card, the card
// composited over it — are each held to AA against the text's colour.
const texts = (page: Page) => {
  const band = pane(page);
  const nav = band.getByRole("navigation", { name: "Contact options" });
  return [
    band.getByText("Contact", { exact: true }),
    band.getByRole("heading", { name: title }),
    band.getByText("Reach out by email, or connect on LinkedIn and GitHub.", {
      exact: true,
    }),
    ...cards.flatMap((card) => {
      const link = nav.getByRole("link", { name: card.name });
      return [
        link.getByText(card.label, { exact: true }),
        link.getByText(card.line, { exact: true }),
        link.getByText("→", { exact: true }),
      ];
    }),
  ];
};

for (const path of paneRenderPaths(contact))
  for (const viewport of viewports)
    test(`every word on the contact pane keeps AA contrast over its gradient at ${viewport.width}x${viewport.height} ${path.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto(path.url);
      await expect(pane(page)).toBeVisible();
      const measured = [];
      for (const text of texts(page)) {
        await text.scrollIntoViewIfNeeded();
        const style = await styleOf(text);
        // llmlint: ignore[tests_mirror_real_usage] The text's own colour is a computed style.
        const color = await text.evaluate(
          (element) => getComputedStyle(element).color,
        );
        measured.push({ text, style, color: parseCssColor(color) });
      }
      // Hide only the glyphs; every background, card and border still paints.
      // llmlint: ignore-block[e2e_uses_accessible_selectors] This style selects nothing a visitor interacts with: it simulates a page with transparent glyphs, a condition no user can reach, so the contrast check can read the pixels painted behind the text, and a stylesheet can address the pane's text only by a CSS selector.
      // llmlint: ignore[tests_mirror_real_usage] Rating contrast over a gradient needs the pixels painted behind the text without the text on top; the injected style hides only glyph colour, after every visible assertion has run against the untouched page.
      await page.addStyleTag({
        content:
          ".contact-pane, .contact-pane * { color: transparent !important; }",
      });
      // llmlint: ignore-end[e2e_uses_accessible_selectors]
      for (const { text, style, color } of measured) {
        await text.scrollIntoViewIfNeeded();
        // The glyphs' own extent, not the element's box: a block's box spans
        // the whole pane, far wider than the text drawn in it.
        // llmlint: ignore[tests_mirror_real_usage] Where the glyphs are painted is layout, which only a DOM range over the text reports.
        const clip = await text.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const { x, y, width, height } = range.getBoundingClientRect();
          return { x, y, width, height };
        });
        // The capture is decoded by the browser itself, so the journey reads
        // painted pixels without pulling an image codec into the workspace.
        const pixels = await page.evaluate(
          async (png) => {
            const bitmap = await createImageBitmap(
              await (await fetch(`data:image/png;base64,${png}`)).blob(),
            );
            const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
            const context = canvas.getContext("2d");
            context?.drawImage(bitmap, 0, 0);
            return Array.from(
              context?.getImageData(0, 0, bitmap.width, bitmap.height).data ??
                [],
            );
          },
          (await page.screenshot({ clip })).toString("base64"),
        );
        let lightest: Rgba = [0, 0, 0, 1];
        let darkest: Rgba = [255, 255, 255, 1];
        for (let offset = 0; offset < pixels.length; offset += 4) {
          const pixel: Rgba = [
            pixels[offset] ?? 0,
            pixels[offset + 1] ?? 0,
            pixels[offset + 2] ?? 0,
            1,
          ];
          if (relativeLuminance(pixel) > relativeLuminance(lightest))
            lightest = pixel;
          if (relativeLuminance(pixel) < relativeLuminance(darkest))
            darkest = pixel;
        }
        const required = requiredContrast(
          Number.parseFloat(style.fontSize),
          style.fontWeight,
        );
        for (const behind of [lightest, darkest])
          expect(
            contrastRatio(composite(color, behind), behind),
            `${await text.textContent()} over rgb(${behind.slice(0, 3).join(", ")})`,
          ).toBeGreaterThanOrEqual(required);
      }
    });

for (const path of paneRenderPaths(contact))
  test(`contact action cards carry the live site's envelope, LinkedIn and GitHub glyphs ${path.name}`, async ({
    page,
  }) => {
    await page.goto(path.url);
    const actions = page.getByRole("navigation", { name: "Contact options" });
    await expect(actions.getByRole("link")).toHaveCount(3);
    for (const [name, glyph] of [
      [/^Email/, "envelope"],
      [/^LinkedIn/, "linkedin"],
      [/^GitHub/, "github"],
    ] satisfies ReadonlyArray<readonly [RegExp, string]>) {
      const link = actions.getByRole("link", { name });
      const icon = await expectIcon(page, link, glyph);
      // About 1.6em, as the live site's cards drew them, within the 32px cap.
      expect(icon.width).toBeGreaterThan(20);
      expect(icon.width).toBeLessThanOrEqual(32);
    }
    // llmlint: ignore-block[e2e_uses_accessible_selectors] Icons have no role of their own; this reads the attribute Icon writes to prove no other glyph is drawn here.
    await expect(
      actions.locator('svg[data-icon="phone"], svg[data-icon="location-dot"]'),
    ).toHaveCount(0);
    // llmlint: ignore-end[e2e_uses_accessible_selectors]
  });

// Variant F of the contact-fade mock-ups (docs/mockups/contact-fade-and-skills
// on PR #158), read from the composed Home page's own pixels the way the
// mock-ups measured it: with the band's content hidden, each pixel row is
// averaged across the full width in OKLab. A fade's length is the run of rows,
// from the band's edge, whose lightness lies between 2% and 98% of the way from
// the warm grey to the band's darkest row. Option B measured about 135px on
// desktop and 90px on phone; F runs at least 1.7 times that on desktop and 1.6
// times on phone, and its mid-tone is F's mauve-grey (#827e93, hue 294°)
// rather than B's blue-grey (#7c8691, hue 253°).
const fadeCases = [
  { viewport: desktop, optionB: 135, longerThanB: 1.7 },
  { viewport: phone, optionB: 90, longerThanB: 1.6 },
];

/** Row averages, in OKLab, of a captured band, and each row's widest spread. */
type Row = { lightness: number; spread: number; centre: Rgba };

function oklab([red, green, blue]: Rgba) {
  const linear = (channel: number) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [linear(red), linear(green), linear(blue)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bAxis = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    lightness: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    chroma: Math.hypot(a, bAxis),
    hue: ((Math.atan2(bAxis, a) * 180) / Math.PI + 360) % 360,
  };
}

/** The run of fade rows from index 0 inward, by the mock-ups' 2%–98% rule. */
function fadeRun(rows: readonly Row[], light: number, dark: number) {
  const range = light - dark;
  let start = 0;
  while ((rows[start]?.lightness ?? dark) > light - 0.02 * range) start += 1;
  let end = start;
  while ((rows[end]?.lightness ?? dark) > dark + 0.02 * range) end += 1;
  return rows.slice(start, end);
}

for (const { viewport, optionB, longerThanB } of fadeCases)
  test(`contact band fades in and out of the warm grey as variant F on the composed Home page at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto(contact.host, { waitUntil: "networkidle" });
    const band = pane(page);
    await expect(band).toBeVisible();

    // What the band says and offers stays as it was.
    await expect(band.getByText("Contact", { exact: true })).toBeVisible();
    await expect(band.getByRole("heading", { name: title })).toBeVisible();
    await expect(
      band.getByText("Reach out by email, or connect on LinkedIn and GitHub.", {
        exact: true,
      }),
    ).toBeVisible();
    const links = band
      .getByRole("navigation", { name: "Contact options" })
      .getByRole("link");
    await expect(links).toHaveCount(3);
    const cardBoxes = [];
    for (const [index, card] of cards.entries()) {
      await expect(links.nth(index)).toHaveAccessibleName(card.name);
      await expect(links.nth(index)).toHaveAttribute("href", card.href);
      cardBoxes.push(await box(links.nth(index)));
    }
    if (viewport.width === 375) {
      // One column: each card below the last, at the same left edge.
      for (const [index, card] of cardBoxes.entries())
        if (index > 0) {
          const previous = cardBoxes[index - 1];
          expect(card.x).toBeCloseTo(previous?.x ?? Number.NaN, 0);
          expect(card.y).toBeGreaterThanOrEqual(
            (previous?.y ?? 0) + (previous?.height ?? 0),
          );
        }
      // llmlint: ignore[tests_mirror_real_usage] Sideways overflow is the document's scroll width, which only the document reports.
      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(scrollWidth).toBe(375);
    }

    // Only the band's own paint is measured: its content is hidden.
    // llmlint: ignore-block[e2e_uses_accessible_selectors] This style selects nothing a visitor interacts with: it hides the band's content, a condition no user can reach, so the fade's own pixels can be read, and a stylesheet can address the band's children only by a CSS selector.
    // llmlint: ignore[tests_mirror_real_usage] Measuring the fade needs the band's paint without its text and cards on top; every visible assertion above ran against the untouched page.
    await page.addStyleTag({
      content: ".contact-pane > * { visibility: hidden !important; }",
    });
    // llmlint: ignore-end[e2e_uses_accessible_selectors]
    const bandBox = await box(band);
    // llmlint: ignore[tests_mirror_real_usage] The band's position in the document is layout, which only the page reports.
    const scrollY = await page.evaluate(() => window.scrollY);
    const png = await page.screenshot({
      fullPage: true,
      clip: { ...bandBox, y: bandBox.y + scrollY },
    });
    // The capture is decoded by the browser itself; each row is reduced to
    // its mean colour, its centre pixel and its widest channel spread.
    const raw = await page.evaluate(async (data) => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${data}`)).blob(),
      );
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d");
      context?.drawImage(bitmap, 0, 0);
      const pixels =
        context?.getImageData(0, 0, bitmap.width, bitmap.height).data ?? [];
      return { width: bitmap.width, pixels: Array.from(pixels) };
    }, png.toString("base64"));
    const rows: Row[] = [];
    for (let y = 0; y * raw.width * 4 < raw.pixels.length; y += 1) {
      const pixel = (x: number): Rgba => {
        const offset = (y * raw.width + x) * 4;
        return [
          raw.pixels[offset] ?? 0,
          raw.pixels[offset + 1] ?? 0,
          raw.pixels[offset + 2] ?? 0,
          1,
        ];
      };
      let lightness = 0;
      const low = [255, 255, 255];
      const high = [0, 0, 0];
      for (let x = 0; x < raw.width; x += 1) {
        const colour = pixel(x);
        lightness += oklab(colour).lightness;
        for (const channel of [0, 1, 2]) {
          low[channel] = Math.min(low[channel] ?? 0, colour[channel] ?? 0);
          high[channel] = Math.max(high[channel] ?? 0, colour[channel] ?? 0);
        }
      }
      rows.push({
        lightness: lightness / raw.width,
        spread: Math.max(
          ...[0, 1, 2].map((c) => (high[c] ?? 0) - (low[c] ?? 0)),
        ),
        centre: pixel(Math.floor(raw.width / 2)),
      });
    }

    const light = oklab(
      parseCssColor(await token(page, "color", "--warm-grey")),
    ).lightness;
    const dark = Math.min(...rows.map((row) => row.lightness));
    const navy = oklab(
      parseCssColor(await token(page, "color", "--navy")),
    ).lightness;
    expect(dark).toBeCloseTo(navy, 2);
    // The band starts and ends on the page's warm grey.
    expect(rows[0]?.lightness).toBeCloseTo(light, 2);
    expect(rows.at(-1)?.lightness).toBeCloseTo(light, 2);

    const shortest = optionB * longerThanB;
    for (const { edge, fade } of [
      { edge: "top", fade: fadeRun(rows, light, dark) },
      { edge: "bottom", fade: fadeRun([...rows].reverse(), light, dark) },
    ]) {
      expect(fade.length, `${edge} fade length`).toBeGreaterThanOrEqual(
        shortest,
      );
      // No glow reaches the fade: every row of it is one flat colour.
      for (const row of fade)
        expect(row.spread, `${edge} fade row spread`).toBeLessThanOrEqual(3);
      // The mid-tone, halfway in lightness, is F's mauve-grey.
      const middle = fade.reduce((best, row) =>
        Math.abs(row.lightness - (light + dark) / 2) <
        Math.abs(best.lightness - (light + dark) / 2)
          ? row
          : best,
      );
      const tone = oklab(middle.centre);
      expect(tone.hue, `${edge} mid-tone hue`).toBeGreaterThan(280);
      expect(tone.hue, `${edge} mid-tone hue`).toBeLessThan(310);
      expect(tone.chroma, `${edge} mid-tone chroma`).toBeGreaterThan(0.027);
      for (const [channel, expected] of [0x82, 0x7e, 0x93].entries())
        expect(
          Math.abs((middle.centre[channel] ?? 0) - expected),
          `${edge} mid-tone channel ${channel}`,
        ).toBeLessThanOrEqual(6);
    }
  });
