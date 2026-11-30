import {
  type ChildProcess,
  execFile,
  spawn,
  spawnSync,
} from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { chromium } from "@playwright/test";
import { homePanes } from "@site/e2e-harness";
import { parseImageManifest } from "@site/image-manifest";
import { parseSiteRoutes } from "@site/route-state";
import type { VisualSuite } from "@site/visual-harness";
import { desktopConfig, startFlow } from "lighthouse";
import puppeteer, { type ElementHandle, type Page } from "puppeteer-core";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

const execFileAsync = promisify(execFile);
const workspace = path.resolve(import.meta.dirname, "../..");
const auditScript = path.join(workspace, "scripts/perf/performance-audit.mjs");
const serverScript = path.join(workspace, "scripts/serve/serve-e2e.mjs");
const children: ChildProcess[] = [];
const directories: string[] = [];
const productionConfigSchema = z.object({
  routes: z.array(z.string()).min(1),
  minimumRuns: z.number().int().positive(),
  newUrl: z.string().url(),
  originalUrl: z.string().url(),
});
const productionConfig = productionConfigSchema.parse(
  JSON.parse(
    readFileSync(path.join(workspace, "performance.config.json"), "utf8"),
  ),
);
const routes = parseSiteRoutes(
  JSON.parse(
    readFileSync(path.join(workspace, "apps/shell/src/routes.json"), "utf8"),
  ),
);
const localSuites = Object.values(
  import.meta.glob<VisualSuite>(
    "../../apps/{home,bio,research,software,courses}/visual/scenarios.ts",
    { eager: true, import: "suite" },
  ),
);
const hostPaths = new Map(
  routes.map((route) => [route.remote ?? "home", route.path]),
);
const shellRoutePaths = [...hostPaths.values()];
if (
  productionConfig.routes.length !== shellRoutePaths.length ||
  productionConfig.routes.some((route) => !shellRoutePaths.includes(route))
)
  throw new Error(
    "performance.config.json routes must match the shell route contract",
  );
// A route is one Lighthouse target, and several scenarios resolve to the same
// one — a state captured at three breakpoints is three shots of a single URL —
// so the audit set is deduplicated. Auditing a URL twice would only spend
// another browser run on it, and the findings it writes are keyed by route, so
// a duplicated input never matches the routes the audit reports back.
const localRoutes = [
  ...new Set(
    localSuites.flatMap((suite) =>
      suite.scenarios
        // A permanently-loading skeleton has no Largest Contentful Paint, so it is
        // not a meaningful Lighthouse target. The app contract still supplies the
        // content-bearing happy, empty, and error states for both render paths.
        .filter(({ state }) => state !== "loading")
        .map(({ query = "", render }) => {
          const base =
            render === "standalone"
              ? `/remotes/${suite.project}/`
              : hostPaths.get(suite.project);
          if (base === undefined)
            throw new Error(`No shell route is declared for ${suite.project}`);
          return `${base}${query}`;
        }),
    ),
  ),
];
const localUrlSchema = z
  .string()
  .url()
  .refine((value) => new URL(value).protocol === "http:");
const findingsSchema = z.object({
  environment: z.object({ formFactor: z.literal("desktop") }),
  sites: z.object({
    new: z.object({
      routes: z.record(
        z.string(),
        z.object({ performance: z.number().finite() }),
      ),
    }),
  }),
});

// The image weight each host-composed route loads in its happy state, for the
// `route-image-transfer-bytes` budget to read. Recorded, never asserted
// against a threshold here: the budget owns that. The directory is the one the
// e2e target passes in as PERF_TELEMETRY_DIR and declares as its Nx output;
// project-contracts.spec.ts fails when the two differ.
const telemetryDirSchema = z
  .string({
    message:
      "PERF_TELEMETRY_DIR is unset; run the audit through just e2e-project tooling-perf",
  })
  .min(1)
  .transform((value) => path.resolve(workspace, value))
  .refine(
    (directory) => {
      const relative = path.relative(workspace, directory);
      return (
        relative !== "" &&
        !relative.startsWith("..") &&
        !path.isAbsolute(relative)
      );
    },
    {
      message:
        "PERF_TELEMETRY_DIR must resolve to a directory inside the workspace",
    },
  );
const telemetryDir = telemetryDirSchema.parse(process.env.PERF_TELEMETRY_DIR);
const imageTelemetry = path.join(telemetryDir, "route-image-bytes.json");
const lighthouseImagesSchema = z.object({
  audits: z.object({
    "resource-summary": z.object({
      details: z.object({
        items: z.array(
          z.object({
            resourceType: z.string(),
            // Refused here, before they are summed, so a negative or
            // fractional figure can never lower or corrupt a route's total.
            transferSize: z.number().int().nonnegative(),
            requestCount: z.number().int().nonnegative(),
          }),
        ),
      }),
    }),
    "network-requests": z.object({
      details: z.object({
        items: z.array(
          z.object({
            // Parsed here, so only a URL that resolves reaches the filter and
            // the telemetry; a data: URI parses too, and is filtered below.
            url: z.string().refine((value) => URL.canParse(value), {
              message: "Lighthouse listed a request whose url does not parse",
            }),
            resourceType: z.string().optional(),
          }),
        ),
      }),
    }),
  }),
});
const imageTelemetrySchema = z.object({
  schemaVersion: z.literal(1),
  routes: z.record(
    z.string(),
    z.object({
      transferBytes: z.number().int().nonnegative(),
      requestCount: z.number().int().nonnegative(),
      urls: z.array(z.string().url()),
    }),
  ),
});
type ImageTelemetry = z.infer<typeof imageTelemetrySchema>;
type RouteImages = ImageTelemetry["routes"][string];

/** One original an owner declares, and the derivative files it generated. */
interface DeclaredImage {
  owner: string;
  name: string;
  derivatives: ReadonlySet<string>;
}

/**
 * Every original `owner` declares in its `images.json`, each with the
 * derivative files its generated module records.
 */
function declaredImages(owner: string): DeclaredImage[] {
  const assets = path.join(workspace, owner, "src/assets");
  const manifest = path.join(assets, "images.json");
  if (!existsSync(manifest)) return [];
  return parseImageManifest(readFileSync(manifest, "utf8"), manifest).map(
    ({ name }) => {
      const module = path.join(assets, "optimized", `${name}.ts`);
      const derivatives = new Set(
        [
          ...readFileSync(module, "utf8").matchAll(
            /^\/\/ derivative (\S+) sha256 [0-9a-f]{64}$/gm,
          ),
        ].map(([, file]) => `${file}`),
      );
      // An empty set would make every visit look as if it skipped the image,
      // so a module this no longer reads is named rather than misreported.
      if (derivatives.size === 0)
        throw new Error(
          `${module} records no derivative; run just optimize-images`,
        );
      return { owner, name, derivatives };
    },
  );
}

// Every image a route shows, from the tree: what each remote composing the
// route declares, Home's panes included, and the layout's header logo.
const expectedImages = new Map(
  routes.map((route) => [
    route.path,
    [
      ...(route.remote
        ? [`apps/${route.remote}`]
        : [
            "apps/home",
            ...homePanes(workspace).map(({ remote }) => `apps/${remote}`),
          ]),
      "libs/layout",
    ].flatMap(declaredImages),
  ]),
);

/** A built asset's file name without the content hash the bundler adds. */
function unhashedName(url: string) {
  return (new URL(url).pathname.split("/").pop() ?? "").replace(
    /\.[0-9a-f]{8,}(\.[a-z]+)$/,
    "$1",
  );
}

/**
 * Every declared image a route's recorded URLs hold no derivative of, as the
 * route and the image, so a figure taken from a visit that left an image
 * unloaded is refused rather than reported.
 */
function unrecordedImages(telemetry: ImageTelemetry) {
  return [...expectedImages].flatMap(([route, images]) => {
    const recorded = new Set(
      (telemetry.routes[route]?.urls ?? []).map(unhashedName),
    );
    return images
      .filter(
        ({ derivatives }) =>
          ![...derivatives].some((file) => recorded.has(file)),
      )
      .map(
        ({ owner, name }) =>
          `${route} recorded no derivative of ${owner}'s ${name}`,
      );
  });
}

// llmlint: ignore-block[e2e_uses_accessible_selectors] The audit waits on every image a page holds, decorative ones included, which no accessible locator can enumerate; the controls it presses are found by role and name.
/**
 * Resolves once every image displayed inside `root` has had its response: it
 * is complete with a decoded width, which an image still waiting on its
 * request does not report.
 */
async function displayedImagesLoaded(page: Page, root: ElementHandle<Element>) {
  await page.waitForFunction(
    (element) =>
      [...document.images]
        .filter((image) => element.contains(image) && image.checkVisibility())
        .every((image) => image.complete && image.naturalWidth > 0),
    {},
    root,
  );
}

/**
 * Steps Home's carousel through its own next control until every story has
 * been shown with its banner loaded. The pane's timed rotation can advance
 * between presses, so a story counts as shown only once its position is read
 * from the carousel and its displayed banner's response has arrived; a story
 * the rotation skipped is reached on a later press rather than missed.
 */
async function showEveryBanner(page: Page) {
  const carousel = await page.waitForSelector(
    '::-p-aria([name="Featured work"][role="region"])',
  );
  if (!carousel) throw new Error("Home rendered no Featured work carousel");
  const next = await carousel.waitForSelector(
    '::-p-aria([name="Next featured story"][role="button"])',
  );
  if (!next) throw new Error("Home's carousel rendered no next control");
  const position = () =>
    carousel.evaluate((element) => {
      const match = /Story (\d+) of (\d+)/.exec(element.textContent ?? "");
      return match ? { story: Number(match[1]), of: Number(match[2]) } : null;
    });
  const shown = new Set<number>();
  for (let press = 0; press < 40; press += 1) {
    const before = await position();
    if (!before) throw new Error("Home's carousel names no story position");
    await displayedImagesLoaded(page, carousel);
    const after = await position();
    // Counted only when the rotation did not move the carousel while its
    // banner loaded, so the banner that loaded is this story's.
    if (after?.story === before.story) shown.add(before.story);
    if (shown.size === before.of) return;
    await next.click();
  }
  throw new Error(
    `Home's carousel showed only stories ${[...shown].sort((a, b) => a - b).join(", ")} with their banners loaded`,
  );
}

/** Scrolls to the end as a reader does, until every lazy image has loaded. */
async function readToTheEnd(page: Page) {
  for (let step = 0; step < 60; step += 1) {
    const atEnd = await page.evaluate(
      () =>
        window.scrollY + window.innerHeight >= document.body.scrollHeight - 1,
    );
    if (atEnd) break;
    await page.mouse.wheel({ deltaY: 600 });
    await new Promise((resolve) => setTimeout(resolve, 75));
  }
  await page.waitForFunction(() =>
    [...document.images].every((image) => image.complete),
  );
  await page.waitForNetworkIdle({ idleTime: 250 });
}
// llmlint: ignore-end[e2e_uses_accessible_selectors]

/**
 * One route's images over a Lighthouse user flow: a single first-visit
 * navigation step that stays open while the visitor reads to the end and, on
 * Home, shows every carousel banner, so below-the-fold and later-banner images
 * count. One step rather than a navigation then a timespan, because Home's
 * timed rotation keeps fetching banners on its own: between two steps
 * Lighthouse records nothing, so a banner the rotation brought up there was
 * cached before the timespan began and no step held its request.
 */
async function lighthouseFlowReports(page: Page, url: string, home: boolean) {
  const flow = await startFlow(page, { config: desktopConfig });
  await flow.startNavigation();
  await page.goto(url);
  if (home) await showEveryBanner(page);
  await readToTheEnd(page);
  await flow.endNavigation();
  const { steps } = await flow.createFlowResult();
  return steps.map((step) => step.lhr);
}

/**
 * One route's image totals over its flow's step reports, each parsed at the
 * schema boundary, so a malformed report is refused rather than recorded.
 */
function routeImages(reports: readonly unknown[]) {
  return reports.reduce<RouteImages>(
    (total, report) => {
      const { audits } = lighthouseImagesSchema.parse(report);
      const images = audits["resource-summary"].details.items.find(
        (item) => item.resourceType === "image",
      );
      return {
        transferBytes: total.transferBytes + (images?.transferSize ?? 0),
        requestCount: total.requestCount + (images?.requestCount ?? 0),
        urls: [
          ...total.urls,
          ...audits["network-requests"].details.items
            // A data: URI is listed but was never requested, and Lighthouse
            // counts no request or transfer for it.
            .filter(
              (item) =>
                item.resourceType === "Image" && !item.url.startsWith("data:"),
            )
            .map((item) => item.url),
        ],
      };
    },
    { transferBytes: 0, requestCount: 0, urls: [] },
  );
}

/**
 * Writes each route's image totals to `file`, parsing every report first, so
 * a refused report leaves no telemetry behind.
 */
function saveImageTelemetry(
  file: string,
  reportsByRoute: Readonly<Record<string, readonly unknown[]>>,
) {
  const routes = Object.fromEntries(
    Object.entries(reportsByRoute).map(([route, reports]) => [
      route,
      routeImages(reports),
    ]),
  );
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(
    file,
    `${JSON.stringify({ schemaVersion: 1, routes }, null, 2)}\n`,
  );
}

async function measureAndWriteImageTelemetry(baseUrl: string) {
  const browser = await puppeteer.launch({
    executablePath: chromium.executablePath(),
    args: ["--no-sandbox"],
  });
  const measured: Record<string, unknown[]> = {};
  try {
    // llmlint: ignore[changed_behavior_has_e2e] The budget holds the image bytes a visitor downloads, and visitors only load the host-composed routes in their content state: standalone remote documents are development entry points no visitor receives, and the loading, empty and error states download a subset of the content state's images, so the happy host-composed route is the upper bound the budget must hold.
    for (const route of shellRoutePaths) {
      const page = await browser.newPage();
      measured[route] = await lighthouseFlowReports(
        page,
        new URL(route.replace(/^\//, ""), baseUrl).href,
        route === "/",
      );
      await page.close();
    }
  } finally {
    await browser.close();
  }
  saveImageTelemetry(imageTelemetry, measured);
}

async function startLocalSite() {
  const reservation = createServer();
  await new Promise<void>((resolve) =>
    reservation.listen(0, "127.0.0.1", resolve),
  );
  const address = z
    .object({ port: z.number().int().min(1).max(65_535) })
    .parse(reservation.address());
  await new Promise<void>((resolve, reject) =>
    reservation.close((error) => (error ? reject(error) : resolve())),
  );
  const child = spawn(process.execPath, [serverScript], {
    cwd: workspace,
    env: { ...process.env, PORT: String(address.port) },
    stdio: ["ignore", "ignore", "inherit"],
  });
  children.push(child);
  const url = localUrlSchema.parse(
    `http://127.0.0.1:${address.port}/nick-derobertis-site/`,
  );
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return url;
    } catch {
      // The child process is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`real application server did not become ready at ${url}`);
}

async function createLocalConfig(url: string, routes = localRoutes) {
  const directory = await mkdtemp(path.join(tmpdir(), "perf-browser."));
  directories.push(directory);
  const filename = path.join(directory, "config.json");
  writeFileSync(
    filename,
    JSON.stringify({
      routes,
      minimumRuns: 1,
      newUrl: url,
      originalUrl: url,
    }),
  );
  return { directory, filename };
}

afterEach(async () => {
  await Promise.all(
    children.splice(0).map(async (child) => {
      if (child.exitCode !== null) return;
      const exited = once(child, "exit");
      child.kill("SIGTERM");
      await exited;
    }),
  );
  await Promise.all(
    directories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true })),
  );
});

describe("performance audit real-browser e2e CLI", () => {
  it("drives every audit and report mode from real local browser results", async () => {
    const url = await startLocalSite();
    const { directory, filename } = await createLocalConfig(url);
    const rawDirectory = path.join(directory, "raw-lighthouse");
    const result = await execFileAsync(
      process.execPath,
      [auditScript, "--config", filename],
      {
        cwd: directory,
        timeout: 600_000,
        env: {
          ...process.env,
          PERF_RAW_DIR: rawDirectory,
          PERF_LOCAL_REUSE_IDENTICAL: "1",
        },
      },
    );

    expect(result.stdout).toContain(
      `Performance comparison complete for ${localRoutes.length} routes`,
    );
    expect(result.stdout).not.toContain('"schemaVersion"');
    const findings = findingsSchema.parse(
      JSON.parse(
        readFileSync(path.join(directory, "docs/perf-findings.json"), "utf8"),
      ),
    );
    expect(Object.keys(findings.sites.new.routes).sort()).toEqual(
      [...localRoutes].sort(),
    );
    for (const route of localRoutes) {
      // llmlint: ignore[tests_hold_no_nonfunctional_thresholds] A liveness check that Lighthouse really audited this route, not a performance budget: a run that audited nothing scores 0, which findingsSchema accepts.
      expect(findings.sites.new.routes[route]?.performance).toBeGreaterThan(0);
    }
    expect(findings.environment.formFactor).toBe("desktop");

    const summarized = await execFileAsync(
      process.execPath,
      [auditScript, "--config", filename, "--summarize-fixtures", rawDirectory],
      { cwd: directory },
    );
    expect(summarized.stdout).toContain(
      `Performance comparison complete for ${localRoutes.length} routes`,
    );

    const fresh = spawnSync(
      process.execPath,
      [auditScript, "--config", filename, "--check-report"],
      { cwd: directory, encoding: "utf8" },
    );
    expect(fresh.status, fresh.stderr).toBe(0);
    writeFileSync(path.join(directory, "docs/perf-report.md"), "stale\n");
    const stale = spawnSync(
      process.execPath,
      [auditScript, "--config", filename, "--check-report"],
      { cwd: directory, encoding: "utf8" },
    );
    expect(stale.status).toBe(1);
    expect(stale.stderr).toContain("just perf-refresh-report");

    const refreshed = spawnSync(
      process.execPath,
      [auditScript, "--config", filename, "--refresh-report"],
      { cwd: directory, encoding: "utf8" },
    );
    expect(refreshed.status, refreshed.stderr).toBe(0);

    const rawHome = path.join(rawDirectory, "new-home-1.json");
    writeFileSync(rawHome, "{}");
    const malformed = spawnSync(
      process.execPath,
      [auditScript, "--config", filename, "--summarize-fixtures", rawDirectory],
      { cwd: directory, encoding: "utf8" },
    );
    expect(malformed.status).toBe(1);
    expect(malformed.stderr).toContain("fixture new-home-1.json is invalid");
  }, 1_200_000);

  // llmlint: ignore[budgets_reuse_gate_telemetry] The budget's measure is Lighthouse's image resource-summary rows under its desktop preset (1350x940, DPR 1), over one navigation step held open while the visitor reads the route to its end; the shell's image-provenance journey runs in Playwright at its own viewports without Lighthouse, so it cannot produce that figure, and this audit's suite is the gate that already runs Lighthouse over the composed site.
  it("measures every image each route shows through a Lighthouse user flow", async () => {
    const url = await startLocalSite();
    await measureAndWriteImageTelemetry(url);

    const telemetry = imageTelemetrySchema.parse(
      JSON.parse(readFileSync(imageTelemetry, "utf8")),
    );
    expect(Object.keys(telemetry.routes).sort()).toEqual(
      [...shellRoutePaths].sort(),
    );
    for (const [route, images] of Object.entries(telemetry.routes))
      expect(images.urls, route).toHaveLength(images.requestCount);
    expect(unrecordedImages(telemetry)).toEqual([]);
  }, 600_000);

  it("refuses telemetry whose visit left an image unloaded, naming the route and image", () => {
    const software = expectedImages.get("/software") ?? [];
    const dropped = software.find(({ name }) => name.startsWith("logo-"));
    if (!dropped) throw new Error("/software declares no project logo");
    // Every expected image recorded once, as its first derivative's built
    // URL, except the one software logo the fixture leaves out.
    const fixture: ImageTelemetry = {
      schemaVersion: 1,
      routes: Object.fromEntries(
        [...expectedImages].map(([route, images]) => {
          const urls = images
            .filter((image) => image !== dropped)
            .map(
              ({ derivatives }) =>
                `http://127.0.0.1:4000/nick-derobertis-site/${[...derivatives][0]?.replace(/(\.[a-z]+)$/, ".0123456789abcdef$1")}`,
            );
          return [route, { transferBytes: 0, requestCount: urls.length, urls }];
        }),
      ),
    };

    expect(unrecordedImages(fixture)).toEqual([
      `/software recorded no derivative of apps/software's ${dropped.name}`,
    ]);
  });

  it("keeps image telemetry inside the workspace, refusing a directory that escapes it", () => {
    expect(telemetryDirSchema.parse("dist/telemetry/tooling-perf")).toBe(
      path.join(workspace, "dist/telemetry/tooling-perf"),
    );
    for (const escaping of ["../outside", path.join(tmpdir(), "perf"), "."]) {
      const result = telemetryDirSchema.safeParse(escaping);
      expect(result.success, escaping).toBe(false);
      expect(result.error?.issues.map(({ message }) => message)).toEqual([
        "PERF_TELEMETRY_DIR must resolve to a directory inside the workspace",
      ]);
    }
  });

  it("records only Lighthouse figures and requests that validate, writing nothing otherwise", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "perf-telemetry."));
    directories.push(directory);
    const banner = "http://127.0.0.1:4000/nick-derobertis-site/banner.avif";
    const report = (url: string, transferSize = 512, requestCount = 1) => ({
      audits: {
        "resource-summary": {
          details: {
            items: [{ resourceType: "image", transferSize, requestCount }],
          },
        },
        "network-requests": {
          details: {
            items: [
              { url, resourceType: "Image" },
              {
                url: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
                resourceType: "Image",
              },
              { url: "http://127.0.0.1:4000/app.js", resourceType: "Script" },
            ],
          },
        },
      },
    });

    const accepted = path.join(directory, "accepted/route-image-bytes.json");
    saveImageTelemetry(accepted, { "/": [report(banner), report(banner)] });
    expect(
      imageTelemetrySchema.parse(JSON.parse(readFileSync(accepted, "utf8"))),
    ).toEqual({
      schemaVersion: 1,
      routes: {
        "/": { transferBytes: 1024, requestCount: 2, urls: [banner, banner] },
      },
    });

    const refused = path.join(directory, "refused/route-image-bytes.json");
    expect(() =>
      saveImageTelemetry(refused, { "/": [report("not a url")] }),
    ).toThrow("Lighthouse listed a request whose url does not parse");
    for (const [transferSize, requestCount] of [
      [-512, 1],
      [512.5, 1],
      [512, -1],
      [512, 1.5],
    ])
      expect(() =>
        saveImageTelemetry(refused, {
          "/": [report(banner), report(banner, transferSize, requestCount)],
        }),
      ).toThrow();
    expect(existsSync(refused)).toBe(false);
  });

  it("reports actionable browser startup failure through the real CLI", async () => {
    const url = await startLocalSite();
    const { directory, filename } = await createLocalConfig(url);
    const result = spawnSync(
      process.execPath,
      [auditScript, "--config", filename],
      {
        cwd: directory,
        encoding: "utf8",
        env: {
          ...process.env,
          CHROME_PATH: path.join(directory, "missing-chrome"),
        },
      },
    );

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "correct the reported input or environment",
    );
  }, 30_000);

  it("drives concise success and actionable failure through both just recipes", async () => {
    const url = await startLocalSite();
    const { directory, filename } = await createLocalConfig(url, ["/"]);
    const outputDirectory = path.join(directory, "recipe-output");
    const environment = {
      ...process.env,
      PERF_CONFIG: filename,
      PERF_OUTPUT_DIR: outputDirectory,
      NX_CACHE_DIRECTORY: path.join(directory, "nx-cache"),
    };
    const perf = await execFileAsync("just", ["perf", url, "1"], {
      cwd: workspace,
      env: environment,
      timeout: 120_000,
    });
    expect(perf.stdout.trim().split("\n")).toHaveLength(1);
    expect(perf.stdout).toContain(
      "Performance comparison complete for 1 routes",
    );

    const compare = await execFileAsync(
      "just",
      ["perf-compare", url, url, "1"],
      { cwd: workspace, env: environment, timeout: 120_000 },
    );
    expect(compare.stdout.trim().split("\n")).toHaveLength(1);
    expect(compare.stdout).toContain(
      "Performance comparison complete for 1 routes",
    );

    const perfFailure = spawnSync("just", ["perf", "file:///invalid", "1"], {
      cwd: workspace,
      env: environment,
      encoding: "utf8",
    });
    expect(perfFailure.status).toBe(1);
    expect(perfFailure.stderr).toContain("rerun just perf");

    const compareFailure = spawnSync(
      "just",
      ["perf-compare", url, "file:///invalid", "1"],
      { cwd: workspace, env: environment, encoding: "utf8" },
    );
    expect(compareFailure.status).toBe(1);
    expect(compareFailure.stderr).toContain("rerun just perf-compare");
  }, 180_000);
});
