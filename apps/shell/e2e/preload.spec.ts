import { readFileSync } from "node:fs";
import { expect, type Page, type Request, test } from "@playwright/test";
import {
  hoverUntilPreloading,
  hoverUntilRemoteRequested,
  navLink,
} from "@site/e2e-harness";
import { z } from "zod";

// llmlint: ignore-block[tests_mirror_real_usage] "Hover a link, then click, and the switch is instant" and "startup never fetched that remote at all" are only observable through request and DOM-mutation instrumentation, because a warm arrival is defined by requests that never repeat, a deferred remote by requests that never happen, and both by skeletons that never appear. Every navigation still uses the real header links with real hover and click input.

/**
 * Records the software route's own traffic: its CV domain, the chunk carrying
 * its project grid, and every image requested from anywhere but the site. The
 * cards' logos are the software remote's own derivatives, so a request leaving
 * the site's origin is one no card should make.
 */
function recordSoftwareTraffic(page: Page) {
  const domainRequests: string[] = [];
  const contentRequests: string[] = [];
  const contentResponses: string[] = [];
  const foreignImages: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith("/cv-data/domains/software_projects.json"))
      domainRequests.push(request.url());
    else if (/\/remotes\/software\/software-content\./.test(url.pathname))
      contentRequests.push(request.url());
    else if (
      request.resourceType() === "image" &&
      url.origin !== new URL(page.url()).origin
    )
      foreignImages.push(request.url());
  });
  page.on("response", (response) => {
    if (
      /\/remotes\/software\/software-content\./.test(
        new URL(response.url()).pathname,
      ) &&
      response.ok()
    )
      contentResponses.push(response.url());
  });
  return { contentRequests, contentResponses, domainRequests, foreignImages };
}

/**
 * Holds back the chunk carrying the carousel pane until the returned release is
 * called, so a click can land before Home's preload has settled. Its Skeleton
 * ships in a different chunk and stays available as the Suspense fallback.
 */
async function holdCarouselPane(page: Page) {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  // llmlint: ignore-block[e2e_not_mocked,changed_behavior_has_e2e] Nothing is stubbed here: the real remote chunk is fetched from the real server and served back byte for byte, and only its arrival time moves. Deferring it is the only way to reproduce "the visitor clicked before the preload settled", which is otherwise a millisecond-wide race against a local server.
  await page.route("**/remotes/home-carousel/*.js", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (body.includes("Next featured story")) await held;
    await route.fulfill({ response, body });
  });
  // llmlint: ignore-end[e2e_not_mocked,changed_behavior_has_e2e]
  return () => release();
}

declare global {
  interface Window {
    __statusRoles?: string[];
  }
}

/**
 * Records every `role="status"` skeleton that reaches the document from now on,
 * so a test can assert one never appeared rather than sampling for it.
 */
async function recordStatusRoles(page: Page) {
  // llmlint: ignore-block[e2e_uses_accessible_selectors] This observer matches on the accessible status role itself and reports each skeleton by its accessible name. Playwright locators sample the DOM as it is now, so they cannot answer "did a skeleton ever appear" — only a live MutationObserver can.
  await page.evaluate(() => {
    const seen: string[] = [];
    window.__statusRoles = seen;
    const collect = (node: Node) => {
      if (!(node instanceof Element)) return;
      for (const status of [
        ...(node.matches('[role="status"]') ? [node] : []),
        ...node.querySelectorAll('[role="status"]'),
      ])
        seen.push(
          status.getAttribute("aria-label") ?? status.textContent ?? "",
        );
    };
    collect(document.body);
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) collect(node);
    }).observe(document.body, { childList: true, subtree: true });
  });
  // llmlint: ignore-end[e2e_uses_accessible_selectors]
  return () => page.evaluate(() => window.__statusRoles ?? []);
}

/**
 * Enters Bio through the /story redirect. Arriving at /bio by client-side
 * redirect proves the router owns the document, so a later hover exercises
 * route preloading instead of racing hydration.
 */
async function openBio(page: Page) {
  await page.goto("story", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/bio$/);
  await expect(
    page.getByRole("heading", { name: "Optimizing Life" }),
  ).toBeVisible();
}

const remoteManifestSchema = z.object({
  remotes: z.array(
    z.object({ moduleName: z.string(), entry: z.string().min(1) }),
  ),
  exposes: z.array(
    z.object({
      path: z.string(),
      assets: z.object({
        js: z.object({ sync: z.array(z.string()) }),
        css: z.object({ sync: z.array(z.string()) }),
      }),
    }),
  ),
});

/** The files a remote's `./Page` module cannot resolve without. */
function pageAssets(remoteDirectory: string) {
  const manifest = remoteManifestSchema.parse(
    JSON.parse(readFileSync(`${remoteDirectory}/mf-manifest.json`, "utf8")),
  );
  const page = manifest.exposes.find((expose) => expose.path === "./Page");
  if (!page)
    throw new Error(
      `${remoteDirectory}/mf-manifest.json exposes no ./Page; rebuild with just prerender and rerun just test-e2e`,
    );
  return {
    manifest,
    files: [...page.assets.js.sync, ...page.assets.css.sync],
  };
}

/**
 * Every request Home's hover preload must complete, from the built manifests:
 * Home's own `./Page`, the `./Page` of each pane it composes, and the awards
 * data, the one pane domain fetched rather than bundled. Reading them from the
 * build means a pane Home gains is waited on without editing this journey.
 */
function homePreloadRequests() {
  const remotesDirectory = "dist/apps/shell/remotes";
  const home = pageAssets(`${remotesDirectory}/home`);
  const panes = [
    ...new Set(
      home.manifest.remotes
        .filter((remote) => remote.moduleName === "Page")
        .map((remote) =>
          z
            .string()
            .parse(
              /\/remotes\/([a-z][a-z0-9-]*)\/remoteEntry\.js$/.exec(
                remote.entry,
              )?.[1],
            ),
        ),
    ),
  ];
  if (panes.length === 0)
    throw new Error(
      "Home's mf-manifest.json composes no pane ./Page; rebuild with just prerender and rerun just test-e2e",
    );
  return [
    ...["home", ...panes].flatMap((remote) =>
      (remote === "home"
        ? home
        : pageAssets(`${remotesDirectory}/${remote}`)
      ).files.map((file) => `/remotes/${remote}/${file}`),
    ),
    "/cv-data/domains/awards.json",
  ].sort();
}

/**
 * Watches for Home's hover preload to run to completion. That preload resolves
 * once every pane's page module and the awards data have arrived, so it has
 * settled exactly when each of those requests has finished — succeeded or
 * failed — which is what this waits on, rather than on the page going quiet.
 * Install it before the hover and await the returned settle.
 */
function watchPreload(page: Page) {
  const expected = homePreloadRequests();
  const finished = new Set<string>();
  const settle = (request: Request) => {
    const { pathname } = new URL(request.url());
    const match = expected.find((suffix) => pathname.endsWith(suffix));
    if (match) finished.add(match);
  };
  page.on("requestfinished", settle);
  page.on("requestfailed", settle);
  return async () => {
    await expect
      .poll(() => expected.filter((suffix) => !finished.has(suffix)))
      .toEqual([]);
    page.off("requestfinished", settle);
    page.off("requestfailed", settle);
  };
}

const federationManifestSchema = z.object({
  remotes: z
    .array(
      z.object({
        entry: z.string().regex(/\/remotes\/[a-z][a-z0-9-]*\/remoteEntry\.js$/),
      }),
    )
    .nonempty(),
});
const routeManifestSchema = z.array(
  z.object({
    path: z.string().regex(/^\/(?:[a-z][a-z0-9-]*)?$/),
    label: z.string().min(1),
    remote: z.string().min(1).optional(),
  }),
);

// Which remotes startup could reach for is the shell's own build configuration,
// so these journeys read the federation manifest it produced instead of keeping
// a second inventory a new route remote could outgrow. Home's seven panes are
// composed by the home remote rather than declared here, so they never collide.
const routeRemotes = [
  ...new Set(
    federationManifestSchema
      .parse(
        JSON.parse(readFileSync("dist/apps/shell/mf-manifest.json", "utf8")),
      )
      .remotes.map(({ entry }) =>
        z
          .string()
          .parse(
            /\/remotes\/([a-z][a-z0-9-]*)\/remoteEntry\.js$/.exec(entry)?.[1],
          ),
      ),
  ),
];
const siteRoutes = routeManifestSchema.parse(
  JSON.parse(readFileSync("apps/shell/src/routes.json", "utf8")),
);
// Every leaf route names the remote that owns it. Home is the one route that
// does not, because its remote is itself a host, so it is derived as the
// remaining container: a new route remote that no route claims fails here
// rather than quietly going uncovered.
const leafRoutes = siteRoutes.flatMap((route) =>
  route.remote ? [{ ...route, remote: route.remote }] : [],
);
const [homeRemote, ...unclaimedRemotes] = routeRemotes.filter(
  (remote) => !leafRoutes.some((route) => route.remote === remote),
);
if (homeRemote === undefined || unclaimedRemotes.length > 0)
  throw new Error(
    `Exactly one route remote must be unclaimed by routes.json (Home's); found ${JSON.stringify([homeRemote, ...unclaimedRemotes])}. Align apps/shell/src/routes.json with the shell's federation remotes and rerun just test-e2e`,
  );

/**
 * Records the federated assets each route remote is fetched for. "The visitor
 * never paid for that remote" is a statement about requests that never
 * happened, which no locator can answer, so the request log is the only place
 * this journey can be observed.
 */
function recordRouteRemoteTraffic(page: Page) {
  const fetched = new Map<string, string[]>(
    routeRemotes.map((remote) => [remote, []]),
  );
  page.on("request", (request) => {
    const remote = /\/remotes\/([a-z][a-z0-9-]*)\//.exec(request.url())?.[1];
    const assets = remote === undefined ? undefined : fetched.get(remote);
    assets?.push(request.url().split("/").at(-1) ?? request.url());
  });
  return {
    assetsFor: (remote: string) => [...(fetched.get(remote) ?? [])],
    /** Every route remote the visitor has spent at least one request on. */
    reached: () =>
      routeRemotes.filter((remote) => fetched.get(remote)?.length).sort(),
  };
}

for (const route of leafRoutes)
  test(`entering at ${route.label} fetches its remote alone until another link is hovered`, async ({
    page,
  }) => {
    const { assetsFor, reached } = recordRouteRemoteTraffic(page);

    await page.goto(route.path.slice(1), { waitUntil: "networkidle" });

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(navLink(page, route.label)).toHaveAttribute(
      "aria-current",
      "page",
    );
    // This is the route the visitor asked for, so its remote is the only one
    // startup may spend a request on.
    expect(assetsFor(route.remote)).toContain("remoteEntry.js");
    expect(reached()).toEqual([route.remote]);

    await hoverUntilPreloading(
      page,
      "Home",
      () => assetsFor(homeRemote).length > 0,
    );

    // Hover intent fetches the container and the page chunk behind it.
    await expect.poll(() => assetsFor(homeRemote)).toContain("remoteEntry.js");
    await expect.poll(() => assetsFor(homeRemote).length).toBeGreaterThan(1);
    expect(reached()).toEqual([route.remote, homeRemote].sort());
  });

test("entering at Home hydrates its prerendered panes and still defers the leaf remotes", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  const { assetsFor, reached } = recordRouteRemoteTraffic(page);

  await page.goto("", { waitUntil: "networkidle" });

  await expect(
    page.getByRole("region", { name: "Featured work" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who am I?" })).toBeVisible();
  expect(errors).toEqual([]);
  expect(assetsFor(homeRemote)).toContain("remoteEntry.js");
  expect(reached()).toEqual([homeRemote]);

  // The deferred remotes cost nothing because the document really did hydrate:
  // its header links navigate in place and pull Bio's remote in on demand.
  //
  // Every assertion above this line is about remotes that were never fetched,
  // so the barrier belongs here and nowhere earlier: hovering Bio fetches it.
  // Below the line the claim is the opposite one — that the click was an SPA
  // transition — and that is only true once the router owns the document, which
  // none of the prerendered DOM asserted on above reports.
  const bio = await hoverUntilRemoteRequested(
    page,
    "Bio",
    () => assetsFor("bio").length > 0,
  );
  let documentRequests = 0;
  page.on("request", (request) => {
    if (request.isNavigationRequest()) documentRequests += 1;
  });
  await bio.click();

  await expect(
    page.getByRole("heading", { name: "Optimizing Life" }),
  ).toBeVisible();
  expect(assetsFor("bio")).toContain("remoteEntry.js");
  expect(documentRequests).toBe(0);
});

// llmlint: ignore-block[browser_journeys_run_against_the_built_app] These two Software journeys stay on `shell:e2e`, the app-owned e2e target CLAUDE.md's Journeys section keeps every browser suite on, and they already run against the built app: that target depends on the production prerender, so they navigate the deployed artifact. Splitting e2e into separate projects is a workspace restructure this change does not make.
test("hovering Software preloads its domain data and its project grid", async ({
  page,
}) => {
  const { contentRequests, domainRequests, foreignImages } =
    recordSoftwareTraffic(page);
  await openBio(page);
  expect(domainRequests).toEqual([]);
  expect(contentRequests).toEqual([]);

  await navLink(page, "Software").hover();

  // The page module asks for its grid the moment it loads, so the hover that
  // preloads the route warms the projects as well as the CV data they render.
  await expect.poll(() => contentRequests.length > 0).toBe(true);
  await expect.poll(() => domainRequests.length > 0).toBe(true);
  await expect(
    page.getByRole("heading", { name: "Open-Source Software" }),
  ).toHaveCount(0);
  expect(foreignImages).toEqual([]);
});

test("clicking Software after its preload settles renders skeleton-free cards", async ({
  page,
}) => {
  const { contentRequests, contentResponses, foreignImages } =
    recordSoftwareTraffic(page);
  await openBio(page);
  await navLink(page, "Software").hover();
  await expect.poll(() => contentResponses.length > 0).toBe(true);
  const warmed = [...contentRequests];
  const statusRoles = await recordStatusRoles(page);

  await navLink(page, "Software").click();

  await expect(
    page.getByRole("heading", { name: "Open-Source Software" }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Software projects").getByRole("article"),
  ).toHaveCount(72);
  expect(await statusRoles()).toEqual([]);
  // The warmed grid is the one the click renders: nothing fetches it again.
  expect(contentRequests).toEqual(warmed);

  // Browsing the grid the way a visitor would paints every logo from the
  // software remote's own derivatives; none of them leaves the site.
  for (const logo of await page
    .getByLabel("Software projects")
    .getByRole("img")
    .all())
    await logo.scrollIntoViewIfNeeded();
  await page.waitForLoadState("networkidle");
  expect(foreignImages).toEqual([]);
});
// llmlint: ignore-end[browser_journeys_run_against_the_built_app]

test("clicking Home after its preload settles mounts every pane without a skeleton", async ({
  page,
}) => {
  await openBio(page);
  const preloaded = watchPreload(page);
  await navLink(page, "Home").hover();
  await preloaded();
  const statusRoles = await recordStatusRoles(page);

  await navLink(page, "Home").click();

  await expect(
    page.getByRole("region", { name: "Featured work" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Areas of work" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who am I?" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Let’s build something useful." }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Timeline visualization" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Selected awards" }),
  ).toBeVisible();
  // All seven panes arrive fully rendered: their modules and the one pane that
  // fetches its own data were both warmed, so no skeleton mounts at all.
  expect(await statusRoles()).toEqual([]);
});

test("clicking Home recovers when the warmed awards data is unavailable", async ({
  page,
}) => {
  // llmlint: ignore-block[e2e_not_mocked,changed_behavior_has_e2e] Nothing about the app is stubbed: this makes the awards endpoint answer 503, the real upstream failure the pane's error state exists for, and every other part of the journey is the real shell reached through real hover and click. The e2e provider's `?awards-scenario=error` cannot reach this path, because a client-side navigation to "/" drops the search the awards pane reads.
  await page.route("**/cv-data/domains/awards.json*", (route) =>
    route.fulfill({
      status: 503,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ error: "awards unavailable" }),
    }),
  );
  // llmlint: ignore-end[e2e_not_mocked,changed_behavior_has_e2e]
  await openBio(page);
  const preloaded = watchPreload(page);
  await navLink(page, "Home").hover();
  await preloaded();

  await navLink(page, "Home").click();

  await expect(
    page.getByRole("alert").filter({ hasText: "Awards unavailable" }),
  ).toBeVisible();
  // A pane that cannot warm must not hold back the six that need no data.
  await expect(
    page.getByRole("region", { name: "Featured work" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who am I?" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Timeline visualization" }),
  ).toBeVisible();
});

test("clicking Home before its preload settles still shows pane skeletons", async ({
  page,
}) => {
  const releaseCarouselPane = await holdCarouselPane(page);
  await openBio(page);

  await navLink(page, "Home").click();

  await expect(
    page.getByRole("status", { name: "Loading featured work", exact: true }),
  ).toBeVisible();

  releaseCarouselPane();

  await expect(
    page.getByRole("region", { name: "Featured work" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who am I?" })).toBeVisible();
});
// llmlint: ignore-end[tests_mirror_real_usage]
