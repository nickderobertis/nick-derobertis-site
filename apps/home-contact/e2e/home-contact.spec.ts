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

const viewports = [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
];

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

/** The two gradient layers' colour stops and centres, as the browser computed them. */
function glows(backgroundImage: string) {
  const layers = backgroundImage.split(/,\s*(?=radial-gradient\()/);
  return layers.map((layer) => {
    const centre = /at (\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%/.exec(layer);
    const color = /(rgba?\([^)]*\)|color\(srgb [^)]*\))/.exec(layer);
    return {
      radial: layer.startsWith("radial-gradient("),
      x: Number(centre?.[1]),
      y: Number(centre?.[2]),
      color: parseCssColor(color?.[1] ?? "none"),
    };
  });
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

      // --navy under exactly two radial glows: blue at the upper left, coral
      // at about 35% alpha at the lower right.
      expect(style.backgroundColor).toBe(await token(page, "color", "--navy"));
      const [blue, coral, ...rest] = glows(style.backgroundImage);
      expect(rest).toEqual([]);
      expect(blue?.radial && coral?.radial).toBe(true);
      expect(blue?.color.map(Math.round)).toEqual([31, 111, 163, 1]);
      expect(blue?.x).toBeLessThan(50);
      expect(blue?.y).toBeLessThan(50);
      const coralToken = parseCssColor(await token(page, "color", "--coral"));
      expect(coral?.color.slice(0, 3).map(Math.round)).toEqual(
        coralToken.slice(0, 3),
      );
      expect(coral?.color[3]).toBeGreaterThanOrEqual(0.3);
      expect(coral?.color[3]).toBeLessThanOrEqual(0.4);
      expect(coral?.x).toBeGreaterThan(50);
      expect(coral?.y).toBeGreaterThan(50);

      // Even, generous padding: equal top and bottom of 4.5–7rem, and the
      // site's --space either side.
      const [top, right, bottom, left] = style.padding;
      expect(top).toBe(bottom);
      expect(top).toBeGreaterThanOrEqual(4.5 * 16);
      expect(top).toBeLessThanOrEqual(7 * 16);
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
