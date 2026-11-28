import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { siteRoutes } from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design (CLAUDE.md, Journeys): `shell:e2e` depends on `shell:prerender`, so
// every document below is the composed production artifact.

// The header carries the site's own logo, the document's favicon is that same
// logo, and at a phone's width every link stays reachable without the header
// growing a row of links per kind.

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
    menu: banner.getByRole("button", { name: "Menu", exact: true }),
    nav: banner.getByRole("navigation", { name: "Primary" }).getByRole("link"),
    contacts: banner.getByRole("list", { name: "Contact" }).getByRole("link"),
  };
}

async function tops(links: Locator) {
  return Promise.all(
    (await links.all()).map(async (link) => (await link.boundingBox())?.y),
  );
}

test("at 375px the header folds every link behind one menu a keyboard opens and closes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("", { waitUntil: "networkidle" });
  const { menu, nav, contacts } = headerLinks(page);
  await expect(
    page.getByRole("banner").getByRole("img", { name: "Nick DeRobertis logo" }),
  ).toBeVisible();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  // Closed, the header shows no row of links at all.
  await expect(nav.first()).toBeHidden();
  await expect(contacts.first()).toBeHidden();

  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  for (const label of routes.map(({ link }) => link))
    await expect(nav.getByText(label, { exact: true })).toBeVisible();
  await expect(nav).toHaveCount(routes.length);
  await expect(contacts).toHaveCount(3);
  for (const link of await contacts.all()) await expect(link).toBeVisible();

  // Escape closes it from inside, and the toggle opens and closes it again.
  await nav.first().focus();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(nav.first()).toBeHidden();
  await menu.focus();
  await page.keyboard.press("Space");
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Enter");
  await expect(menu).toHaveAttribute("aria-expanded", "false");

  // A link reached through the menu navigates and folds it away again.
  await page.keyboard.press("Enter");
  await nav.getByText("Bio", { exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/bio$/);
  await expect(menu).toHaveAttribute("aria-expanded", "false");
});

test("at desktop width every nav and contact link shows on one row without the menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("", { waitUntil: "networkidle" });
  const { menu, nav, contacts } = headerLinks(page);
  await expect(menu).toBeHidden();
  await expect(nav).toHaveCount(routes.length);
  await expect(contacts).toHaveCount(3);
  for (const link of [...(await nav.all()), ...(await contacts.all())])
    await expect(link).toBeVisible();
  const rows = new Set(
    [...(await tops(nav)), ...(await tops(contacts))].map((y) =>
      Math.round(y ?? -1),
    ),
  );
  expect(rows.size).toBe(1);
});
