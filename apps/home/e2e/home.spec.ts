import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { homePanes, paneRenderPaths, remoteContract } from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design, as CLAUDE.md's Journeys section records: `home:e2e` depends on
// the production prerender, and scripts/serve/serve-e2e.mjs serves those built
// bytes, so every journey here drives the bundle a visitor receives rather than
// a dev server. Splitting them into a separate e2e project would restructure
// the whole workspace.

// Home owns the composed page: every pane it composes is asserted here through
// both render paths, while each pane owns its own states in its own suite.
const panes = homePanes();
const statefulPanes = panes.flatMap((pane) =>
  pane.states ? [{ ...pane, states: pane.states }] : [],
);
const renderPaths = paneRenderPaths(remoteContract("home"));

for (const path of renderPaths)
  test(`HOME composition loads all pane boundaries ${path.name}`, async ({
    page,
  }) => {
    await page.goto(path.url);
    for (const pane of panes)
      await expect(
        page.getByRole(pane.role, { name: pane.name }),
        pane.remote,
      ).toBeVisible();
  });

// Const assertion, not a cast: it only narrows to the literal values written here, which the lookups below are typed by.
for (const path of renderPaths)
  for (const state of ["empty", "loading", "error"] as const)
    test(`HOME composition exposes its ${state} state ${path.name}`, async ({
      page,
    }) => {
      await page.goto(`${path.url}?state=${state}`);
      await expect(page.getByRole("status")).toHaveCount(statefulPanes.length);
      for (const pane of statefulPanes)
        if (state === "loading")
          await expect(
            page.getByRole("status", { name: pane.loadingName, exact: true }),
          ).toBeVisible();
        else
          await expect(
            page.getByRole("status").filter({ hasText: pane.states[state] }),
          ).toBeVisible();
    });

// Const assertion, not a cast: it only narrows to the literal values written here, which the lookups below are typed by.
for (const path of renderPaths)
  for (const state of ["empty", "loading", "error"] as const)
    test(`HOME composition exposes the timeline ${state} state ${path.name}`, async ({
      page,
    }) => {
      await page.goto(`${path.url}?timeline-state=${state}`);
      if (state === "loading") {
        await expect(
          page.getByRole("status", { name: "Loading timeline", exact: true }),
        ).toBeVisible();
        return;
      }
      const role = state === "error" ? "alert" : "status";
      const message =
        state === "empty"
          ? "No education or employment entries are available."
          : "Timeline unavailable";
      await expect(
        page.getByRole(role).filter({ hasText: message }),
      ).toBeVisible();
    });

for (const path of renderPaths) {
  test(`HOME action links navigate ${path.name}`, async ({ page }) => {
    const internalLinks = [
      ["View Research", "/research"],
      ["View Software", "/software"],
      ["View Courses", "/courses"],
      ["View Bio", "/bio"],
      // Const assertion, not a cast: it only narrows to the literal values written here, which the lookups below are typed by.
    ] as const;
    for (const [name, destination] of internalLinks) {
      await page.goto(path.url);
      await page.getByRole("link", { name, exact: true }).first().click();
      await expect(page).toHaveURL(new RegExp(`${destination}$`));
    }
    await page.goto(path.url);
    // The site header and footer carry the same three channels, so the
    // contact pane's own links are read from the pane's navigation.
    const contact = page.getByRole("navigation", { name: "Contact options" });
    await expect(
      contact.getByRole("link", { name: "Email Send a message" }),
    ).toHaveAttribute("href", "mailto:derobertis.nick@gmail.com");
    await expect(
      contact.getByRole("link", { name: "LinkedIn Connect professionally" }),
    ).toHaveAttribute("href", "https://www.linkedin.com/in/nickderobertis/");
    await expect(
      contact.getByRole("link", { name: "GitHub See open-source work" }),
    ).toHaveAttribute("href", "https://github.com/nickderobertis");
  });
}

// The contact pane is the first full-bleed band in the middle of Home: it has
// to reach both edges of the page and meet the panes above and below it, with
// no strip of page background beside, above or below it.
for (const viewport of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
  // Const assertion, not a cast: it only narrows to the literal values written here, which the lookups below are typed by.
] as const)
  test(`HOME lets the contact band abut its neighbours edge to edge at ${viewport.width}x${viewport.height} host-composed`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("", { waitUntil: "networkidle" });
    const band = page.getByRole("region", {
      name: "Let’s build something useful.",
    });
    await expect(band).toBeVisible();
    // Awards fetches its data, so it is settled before its edge is measured.
    await expect(
      page.getByRole("region", { name: "Selected awards" }),
    ).toBeVisible();
    // llmlint: ignore[tests_mirror_real_usage, e2e_uses_accessible_selectors] The band itself is located by its accessible name. Whether two panes meet is layout: the pane rendered above and below the band are its siblings in Home's composition, whichever remote renders them, and only their boxes say where they meet.
    const edges = await band.evaluate((element) => {
      const own = element.getBoundingClientRect();
      const above = element.previousElementSibling?.getBoundingClientRect();
      const below = element.nextElementSibling?.getBoundingClientRect();
      return {
        left: own.left,
        right: own.right,
        clientWidth: document.documentElement.clientWidth,
        top: own.top,
        bottom: own.bottom,
        aboveBottom: above?.bottom,
        belowTop: below?.top,
      };
    });
    expect(edges.left).toBe(0);
    expect(edges.right).toBe(edges.clientWidth);
    expect(edges.top).toBeCloseTo(edges.aboveBottom ?? Number.NaN, 1);
    expect(edges.bottom).toBeCloseTo(edges.belowTop ?? Number.NaN, 1);
  });

// A pane whose content is wider than the page must not widen the composed
// page with it: a visitor would otherwise scroll sideways past the site.
for (const width of [375, 768, 1280])
  test(`HOME has no horizontal overflow at ${width}px host-composed`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("region", { name: "Selected awards" }),
    ).toBeVisible();
    // llmlint: ignore[tests_mirror_real_usage] Sideways overflow is the document's scroll width against the viewport's, which only the document reports.
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    }));
    expect(widths.scroll).toBeLessThanOrEqual(widths.viewport);
  });

test("script entry points reject invalid inputs with recovery actions", async () => {
  const invalidPort = spawnSync(
    process.execPath,
    ["scripts/serve/serve-e2e.mjs"],
    {
      env: { ...process.env, PORT: "invalid" },
      encoding: "utf8",
    },
  );
  expect(invalidPort.status).not.toBe(0);
  expect(invalidPort.stderr).toContain("run just test-e2e again");
  const occupiedServer = createServer();
  await new Promise<void>((resolve) =>
    occupiedServer.listen(0, "127.0.0.1", resolve),
  );
  const address = occupiedServer.address();
  if (address === null || typeof address === "string")
    throw new Error("Expected a TCP address for the occupied test port");
  const occupiedPort = spawnSync(
    process.execPath,
    ["scripts/serve/serve-e2e.mjs"],
    {
      env: { ...process.env, PORT: String(address.port) },
      encoding: "utf8",
    },
  );
  occupiedServer.close();
  expect(occupiedPort.status).not.toBe(0);
  expect(occupiedPort.stderr).toContain("Choose an available PORT");
  const fixture = await mkdtemp(join(tmpdir(), "site-prerender-"));
  try {
    const output = join(fixture, "output");
    const builds = join(fixture, "builds");
    await mkdir(output);
    await mkdir(builds);
    await cp("dist/apps/shell/index.html", join(output, "index.html"));
    const missing = spawnSync(
      process.execPath,
      ["scripts/compose/compose.mjs"],
      {
        env: {
          ...process.env,
          COMPOSE_OUTPUT: output,
          FRAGMENT_ROOT: builds,
        },
        encoding: "utf8",
      },
    );
    expect(missing.status).not.toBe(0);
    expect(missing.stderr).toContain("Run just check");
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});

test("static routes tolerate malformed Referer headers", async ({
  request,
}) => {
  const response = await request.get("", {
    headers: { referer: "not a valid URL" },
  });
  expect(response.status()).toBe(200);
  await expect(response.text()).resolves.toContain("<html");
});
