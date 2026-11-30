import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { primitiveClasses } from "@site/design-system/classes";
import {
  homePanes,
  opaqueBackground,
  paneRenderPaths,
  remoteContract,
} from "@site/e2e-harness";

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
for (const path of renderPaths)
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 375, height: 812 },
  ])
    test(`HOME lets the contact band abut its neighbours edge to edge at ${viewport.width}x${viewport.height} ${path.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto(path.url, { waitUntil: "networkidle" });
      const band = page.getByRole("region", {
        name: "Let’s build something useful.",
      });
      await expect(band).toBeVisible();
      // Home composes awards immediately above the band and the timeline
      // immediately below it. Awards fetches its data, so it is settled
      // before its edge is measured.
      const above = page.getByRole("region", { name: "Selected awards" });
      const below = page.getByRole("region", {
        name: "Educated and Experienced",
      });
      await expect(above).toBeVisible();
      await expect(below).toBeVisible();
      // llmlint: ignore[tests_mirror_real_usage] The viewport's client width is what "full width" is measured against, and only the document reports it.
      const clientWidth = await page.evaluate(
        () => document.documentElement.clientWidth,
      );
      const [own, aboveBox, belowBox] = await Promise.all(
        [band, above, below].map((pane) => pane.boundingBox()),
      );
      expect(own?.x).toBe(0);
      expect((own?.x ?? Number.NaN) + (own?.width ?? Number.NaN)).toBe(
        clientWidth,
      );
      expect(own?.y).toBeCloseTo(
        (aboveBox?.y ?? Number.NaN) + (aboveBox?.height ?? Number.NaN),
        1,
      );
      expect((own?.y ?? Number.NaN) + (own?.height ?? Number.NaN)).toBeCloseTo(
        belowBox?.y ?? Number.NaN,
        1,
      );
    });

// Design C, the live site's treatment: every section above the contact band
// sits on one warm grey with no band of its own, the live site's faint 1px rule
// parts each from the one above it, and the cards on it are white. The
// contact band keeps its own navy.
const warmGrey = "rgb(241, 233, 233)";
const faintRule = "rgba(0, 0, 0, 0.1)";
const clear = "rgba(0, 0, 0, 0)";
const sectionsAboveContact = [
  "Areas of work",
  "Who am I?",
  "Skilled in…",
  "Selected awards",
];
for (const path of renderPaths)
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 375, height: 812 },
  ])
    test(`HOME sits every section above the contact band on one warm grey, parted by faint rules, at ${viewport.width}px ${path.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto(path.url, { waitUntil: "networkidle" });
      const sections = sectionsAboveContact.map((name) =>
        page.getByRole("region", { name }),
      );
      for (const section of sections) await expect(section).toBeVisible();
      if (path.name === "host-composed")
        await expect(page.getByRole("main")).toHaveCSS(
          "background-color",
          warmGrey,
        );

      let previousBottom = Number.NaN;
      for (const [index, section] of sections.entries()) {
        const name = sectionsAboveContact[index];
        // No section paints a band: each shows the page's warm grey.
        await expect(section, name).toHaveCSS("background-color", clear);
        expect(cssRgb(await opaqueBackground(section)), name).toBe(warmGrey);
        // llmlint: ignore-block[tests_mirror_real_usage, e2e_uses_accessible_selectors] The section is found by its role and name; the rule above it is CSS generated content and each card's fill a computed style, which no accessible query reads, so the section's own ::before and the design system's published Card class are read off the rendered page.
        const { rule, cards } = await section.evaluate((element, card) => {
          const before = getComputedStyle(element, "::before");
          return {
            rule: {
              content: before.content,
              width: before.borderTopWidth,
              style: before.borderTopStyle,
              colour: before.borderTopColor,
              top:
                element.getBoundingClientRect().top +
                Number.parseFloat(before.top),
            },
            cards: [...element.querySelectorAll(`.${card}`)].map(
              (node) => getComputedStyle(node).backgroundColor,
            ),
          };
        }, primitiveClasses.Card);
        // llmlint: ignore-end[tests_mirror_real_usage, e2e_uses_accessible_selectors]
        if (index === 0) expect(rule.content, name).toBe("none");
        else {
          expect(rule, name).toMatchObject({
            width: "1px",
            style: "solid",
            colour: faintRule,
          });
          // The rule lies in the gap between this section and the one above.
          expect(rule.top, name).toBeGreaterThan(previousBottom);
          expect(rule.top, name).toBeLessThan(
            (await section.boundingBox())?.y ?? Number.NaN,
          );
        }
        if (name !== "Who am I?") expect(cards.length, name).toBeGreaterThan(0);
        for (const fill of cards) expect(fill, name).toBe("rgb(255, 255, 255)");
        const box = await section.boundingBox();
        previousBottom = (box?.y ?? Number.NaN) + (box?.height ?? Number.NaN);
      }

      // The contact band keeps its own treatment.
      await expect(
        page.getByRole("region", { name: "Let’s build something useful." }),
      ).toHaveCSS("background-color", "rgb(15, 42, 63)");
    });

function cssRgb(colour: readonly number[]) {
  return `rgb(${colour.slice(0, 3).map(Math.round).join(", ")})`;
}

// A pane whose content is wider than the page must not widen the composed
// page with it: a visitor would otherwise scroll sideways past the site.
for (const path of renderPaths)
  for (const width of [375, 768, 1280])
    test(`HOME has no horizontal overflow at ${width}px ${path.name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path.url, { waitUntil: "networkidle" });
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
