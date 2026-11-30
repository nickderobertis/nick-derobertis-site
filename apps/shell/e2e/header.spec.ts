import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  contrastRatio,
  opaqueBackground,
  parseCssColor,
  siteRoutes,
} from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design (CLAUDE.md, Journeys): `shell:e2e` depends on `shell:prerender`, so
// every document below is the composed production artifact.

// The header carries the site's own logo, the document's favicon is that same
// logo, and the header is design D: a charcoal bar with light-grey uppercase
// page links, coral contact icons, and at a phone's width no menu, the five
// page links sharing one row beneath the brand and the icons.

const routes = siteRoutes();

/** The SHA-256 of the logo's optimized SVG derivative, as `just optimize-images` committed it. */
const logoDerivativeHash = createHash("sha256")
  .update(
    readFileSync("libs/layout/src/assets/optimized/nick-derobertis-site.svg"),
  )
  .digest("hex");

async function servedDerivativeHash(page: Page, url: string) {
  expect(new URL(url).origin, `${url} origin`).toBe(new URL(page.url()).origin);
  const response = await page.request.get(url);
  expect(response.ok(), `${url} status`).toBe(true);
  expect(response.headers()["content-type"]).toMatch(/^image\/svg\+xml/);
  return createHash("sha256")
    .update(await response.body())
    .digest("hex");
}

async function expectLogoAndFavicon(page: Page, where: string) {
  const logo = page
    .getByRole("banner")
    .getByRole("img", { name: "Nick DeRobertis logo", exact: true });
  await expect(logo, where).toBeVisible();
  await expect
    .poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  const source = await logo.evaluate(
    (image: HTMLImageElement) => image.currentSrc,
  );
  expect(await servedDerivativeHash(page, source), `${where} logo`).toBe(
    logoDerivativeHash,
  );
  // llmlint: ignore[e2e_uses_accessible_selectors] A favicon is document metadata in <head>, which has no accessible role to locate it by.
  const icons = page.locator('link[rel~="icon"]');
  await expect(icons, `${where} favicon`).toHaveCount(1);
  await expect(icons).toHaveAttribute("type", "image/svg+xml");
  const favicon = await icons.evaluate((link: HTMLLinkElement) => link.href);
  expect(await servedDerivativeHash(page, favicon), `${where} favicon`).toBe(
    logoDerivativeHash,
  );
}

for (const route of routes) {
  test(`/${route.path} host-composed shows the logo header and its favicon`, async ({
    page,
  }) => {
    await page.goto(route.path, { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: route.heading }).first(),
    ).toBeVisible();
    await expectLogoAndFavicon(page, `/${route.path} host-composed`);
  });

  test(`/${route.path} prerendered on its own shows the logo header and its favicon`, async ({
    browser,
  }) => {
    // The shell's document as prerendered, with no script to compose remotes.
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(route.path);
    await expectLogoAndFavicon(page, `/${route.path} prerendered`);
    await context.close();
  });
}

function headerLinks(page: Page) {
  const banner = page.getByRole("banner");
  return {
    banner,
    brand: banner.getByRole("link", { name: "Nick DeRobertis", exact: true }),
    nav: banner.getByRole("navigation", { name: "Primary" }).getByRole("link"),
    contacts: banner.getByRole("list", { name: "Contact" }).getByRole("link"),
  };
}

async function tops(links: Locator) {
  return Promise.all(
    (await links.all()).map(async (link) => (await link.boundingBox())?.y),
  );
}

// Design D's colours, as the computed styles report them.
const charcoal = "rgb(36, 40, 44)";
const lightGrey = "rgb(217, 220, 223)";
const white = "rgb(255, 255, 255)";
const coral = "rgb(255, 122, 122)";

/** A page link's text colour, its underline, and the bar's colour behind it. */
async function linkPaint(link: Locator) {
  // llmlint: ignore[tests_mirror_real_usage] The link is found by its role and name; its colour and underline are computed styles, which no accessible query reads.
  const { color, underline, textTransform } = await link.evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      color: style.color,
      underline: style.boxShadow,
      textTransform: style.textTransform,
    };
  });
  const background = await opaqueBackground(link);
  return {
    color,
    underline,
    textTransform,
    contrast: contrastRatio(parseCssColor(color), background),
  };
}

type Rgb = [number, number, number];

/**
 * A screenshot's pixels as RGB triples, decoded by the page's own browser:
 * the workspace keeps image codecs out of every app's sources.
 */
async function screenshotRgb(page: Page, png: Buffer) {
  const { width, height, raw } = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const bitmap = await createImageBitmap(
      new Blob([bytes], { type: "image/png" }),
      { colorSpaceConversion: "none", premultiplyAlpha: "none" },
    );
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no 2d context to decode the screenshot");
    context.drawImage(bitmap, 0, 0);
    const rgba = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    let binary = "";
    for (let at = 0; at < rgba.length; at += 4)
      binary += String.fromCharCode(
        rgba[at] ?? 0,
        rgba[at + 1] ?? 0,
        rgba[at + 2] ?? 0,
      );
    return { width: bitmap.width, height: bitmap.height, raw: btoa(binary) };
  }, png.toString("base64"));
  return {
    data: Buffer.from(raw, "base64"),
    info: { width, height, channels: 3 },
  };
}

/**
 * What a link paints on screen, as the visitor sees it: each colour of its
 * screenshot with the number of pixels that carry it, most common first.
 */
async function paintedColours(link: Locator) {
  const { data, info } = await screenshotRgb(
    link.page(),
    await link.screenshot({ animations: "disabled" }),
  );
  const counts = new Map<string, { colour: Rgb; pixels: number }>();
  for (let at = 0; at < data.length; at += info.channels) {
    const colour: Rgb = [data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0];
    const key = colour.join();
    counts.set(key, {
      colour,
      pixels: (counts.get(key)?.pixels ?? 0) + 1,
    });
  }
  return {
    pixels: info.width * info.height,
    colours: [...counts.values()].sort((a, b) => b.pixels - a.pixels),
  };
}

/** Whether `colour` is an antialiased blend of `from` and `to`, within rounding. */
function blendOf(colour: Rgb, from: Rgb, to: Rgb): boolean {
  const span = to.map((channel, at) => channel - (from[at] ?? 0));
  const length = span.reduce((sum, channel) => sum + channel * channel, 0);
  const t = Math.min(
    1,
    Math.max(
      0,
      colour.reduce(
        (sum, channel, at) =>
          sum + (channel - (from[at] ?? 0)) * (span[at] ?? 0),
        0,
      ) / length,
    ),
  );
  return colour.every(
    (channel, at) =>
      Math.abs(channel - ((from[at] ?? 0) + t * (span[at] ?? 0))) <= 4,
  );
}

const rgb = (css: string): Rgb => {
  const [r = 0, g = 0, b = 0] = parseCssColor(css);
  return [r, g, b];
};

const viewports = [
  { name: "1280px", width: 1280, height: 800 },
  { name: "375px", width: 375, height: 812 },
];

for (const viewport of viewports) {
  test(`at ${viewport.name} the header is a charcoal bar with light-grey links, coral contact icons and no menu`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("", { waitUntil: "networkidle" });
    const { banner, nav, contacts } = headerLinks(page);
    await expect(banner).toHaveCSS("background-color", charcoal);
    await expect(banner.getByRole("button")).toHaveCount(0);
    await expect(nav).toHaveCount(routes.length);
    for (const link of [...(await nav.all()), ...(await contacts.all())])
      await expect(link).toBeInViewport({ ratio: 1 });

    // Every page link but the current one rests light grey and uppercase,
    // with no underline, and reads at AA on the bar.
    for (const [index, route] of routes.entries()) {
      const link = nav.nth(index);
      await expect(link).toHaveText(route.link);
      const paint = await linkPaint(link);
      expect(paint.textTransform, route.link).toBe("uppercase");
      expect(paint.contrast, `${route.link} at rest`).toBeGreaterThanOrEqual(
        4.5,
      );
      if (route.path === "") continue;
      expect(paint.color, route.link).toBe(lightGrey);
      expect(paint.underline, route.link).toBe("none");
    }

    // Each contact is its coral glyph alone, named for assistive technology,
    // and reads at 3:1 on the bar.
    await expect(contacts).toHaveCount(3);
    for (const [index, name] of ["Email", "LinkedIn", "GitHub"].entries())
      await expect(contacts.nth(index)).toHaveAccessibleName(name);
    // Each glyph is read off the screen: the bar's charcoal fills the link
    // around it, the glyph itself is solid coral, and every other pixel is
    // only the antialiased edge between the two, so the icon a visitor sees
    // is coral alone on the bar, at 3:1.
    for (const [index, name] of ["Email", "LinkedIn", "GitHub"].entries()) {
      const { pixels, colours } = await paintedColours(contacts.nth(index));
      const [behind] = colours;
      expect(behind?.colour.join(), `${name} background`).toBe(
        rgb(charcoal).join(),
      );
      const glyph = colours.find(
        ({ colour }) => colour.join() === rgb(coral).join(),
      );
      expect(glyph?.pixels ?? 0, `${name} coral pixels`).toBeGreaterThan(
        pixels * 0.05,
      );
      const stray = colours
        .filter(({ colour }) => !blendOf(colour, rgb(charcoal), rgb(coral)))
        .map(({ colour }) => `rgb(${colour.join(", ")})`);
      expect(stray, `${name} paints only coral on charcoal`).toEqual([]);
      const painted = (colour: Rgb = [0, 0, 0]) =>
        parseCssColor(`rgb(${colour.join(", ")})`);
      expect(
        contrastRatio(painted(glyph?.colour), painted(behind?.colour)),
        `${name} contrast`,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  test(`at ${viewport.name} a hovered page link turns white with a white underline`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("", { waitUntil: "networkidle" });
    const { nav } = headerLinks(page);
    for (const [index, route] of routes.entries()) {
      if (route.path === "") continue;
      const link = nav.nth(index);
      await link.hover();
      await expect(link).toHaveCSS("color", white);
      const paint = await linkPaint(link);
      expect(paint.underline, route.link).toContain(white);
      expect(paint.underline, route.link).toContain("-2px");
      expect(paint.contrast, `${route.link} hovered`).toBeGreaterThanOrEqual(
        4.5,
      );
    }
    // Moving off a link returns it to its resting light grey.
    await page.mouse.move(0, viewport.height - 1);
    await expect(nav.nth(routes.length - 1)).toHaveCSS("color", lightGrey);
  });

  test(`at ${viewport.name} the current page's link is coral with a coral underline`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    for (const route of routes) {
      await page.goto(route.path, { waitUntil: "networkidle" });
      const primary = page
        .getByRole("banner")
        .getByRole("navigation", { name: "Primary" });
      // The visitor's page is the one link that announces itself as current.
      for (const other of routes)
        if (other !== route)
          await expect(
            primary.getByRole("link", { name: other.link, exact: true }),
          ).not.toHaveAttribute("aria-current", "page");
      const current = primary.getByRole("link", {
        name: route.link,
        exact: true,
      });
      await expect(current).toHaveAttribute("aria-current", "page");
      await expect(current).toHaveText(route.link);
      await expect(current).toHaveCSS("color", coral);
      const paint = await linkPaint(current);
      expect(paint.underline, route.link).toContain(coral);
      expect(paint.underline, route.link).toContain("-2px");
      expect(paint.contrast, `${route.link} current`).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });
}

test("at 375px every page link fits in one row beneath the brand and the contact icons, with no sideways scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("", { waitUntil: "networkidle" });
  const { brand, nav, contacts } = headerLinks(page);
  const brandBox = await brand.boundingBox();
  expect(brandBox).not.toBeNull();
  if (!brandBox) return;
  // The brand and the icons share the top row.
  for (const contact of await contacts.all()) {
    const box = await contact.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    expect(box.y).toBeLessThan(brandBox.y + brandBox.height);
    expect(box.y + box.height).toBeGreaterThan(brandBox.y);
    expect(box.x).toBeGreaterThan(brandBox.x + brandBox.width);
  }
  // All five page links share one row, below the brand.
  const rows = new Set((await tops(nav)).map((y) => Math.round(y ?? -1)));
  expect(rows.size).toBe(1);
  const [row = -1] = rows;
  expect(row).toBeGreaterThanOrEqual(brandBox.y + brandBox.height - 1);
  // llmlint: ignore[tests_mirror_real_usage] Sideways scrolling is the document's own scroll width against its viewport, which no accessible query reads.
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);

  // The keyboard reaches the brand, then every page link, then every contact.
  await page.keyboard.press("Tab");
  await expect(brand).toBeFocused();
  for (const link of [...(await nav.all()), ...(await contacts.all())]) {
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
  }
  // And a page link reached that way navigates.
  for (let step = 0; step < 3; step++) await page.keyboard.press("Shift+Tab");
  await expect(nav.last()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(
    new RegExp(`/${routes[routes.length - 1]?.path ?? ""}$`),
  );
});

test("at 1280px every nav and contact link shows on one row beside the brand", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("", { waitUntil: "networkidle" });
  const { nav, contacts } = headerLinks(page);
  await expect(nav).toHaveCount(routes.length);
  await expect(contacts).toHaveCount(3);
  for (const link of [...(await nav.all()), ...(await contacts.all())])
    await expect(link).toBeVisible();
  const centres = await Promise.all(
    [...(await nav.all()), ...(await contacts.all())].map(async (link) => {
      const box = await link.boundingBox();
      return Math.round((box?.y ?? 0) + (box?.height ?? 0) / 2);
    }),
  );
  expect(Math.max(...centres) - Math.min(...centres)).toBeLessThanOrEqual(2);
});
