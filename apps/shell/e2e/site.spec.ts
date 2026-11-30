import {
  expect,
  type Locator,
  type Page,
  type Response,
  type Route,
  test,
} from "@playwright/test";
import {
  type HomePaneRemote,
  homePanes,
  hoverUntilRemoteRequested,
  type RouteContract,
  type RoutePath,
  remoteContract,
  siteRoutes,
} from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace has no separate e2e project by design: `shell:e2e` depends on
// `shell:prerender`, which composes and gates the production artifact, and
// scripts/serve/serve-e2e.mjs then serves those built bytes, so every journey
// below drives the bundle a visitor receives rather than a dev server. Nothing
// unrelated pays for the browser either — the e2e target is dispatched by
// affected selection, so it starts only for a change that reaches the shell.

// The route inventory and the panes Home composes are one contract each, owned
// by @site/e2e-harness and joined there to the manifests that publish them.
const pages = siteRoutes();

for (const route of pages)
  test(`${route.link} direct route resolves all project-path assets`, async ({
    page,
  }) => {
    const failures: string[] = [];
    page.on("response", (response) => {
      if (response.status() >= 400)
        failures.push(`${response.status()} ${response.url()}`);
    });
    await page.goto(route.path);
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: route.heading }),
    ).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    expect(failures).toEqual([]);
  });

test("every route has useful HTML with JavaScript disabled", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const route of pages) {
    await page.goto(route.path);
    await expect(
      page.getByRole("heading", {
        name: route.heading,
      }),
    ).toBeVisible();
    await expect(page).toHaveTitle(/Nick DeRobertis/);
  }
  await context.close();
});

/**
 * Every piece of substantive content the route contract names, read off the
 * page the way a visitor reads it.
 *
 * A route that renders a CV domain carries one entry per title that domain
 * lists, so reading only the first would leave most of what the route was built
 * to show unproven: a document that dropped every paper but the first, or every
 * project below the fold, would still pass. `where` names the render path, so a
 * missing title says which of them lost it.
 *
 * A title can also be spelled inside copy a visitor cannot see yet — one
 * course's prerequisites name another course — so the visible matches are what
 * this reads: the claim is that someone on this page can read the title, not
 * that the markup mentions it somewhere.
 */
async function expectSubstantiveContent(
  page: Page,
  route: RouteContract,
  where: string,
): Promise<void> {
  for (const feature of route.features)
    await expect(
      page
        .getByText(feature, { exact: false })
        .filter({ visible: true })
        .first(),
      `${route.link} ${where}: ${feature}`,
    ).toBeVisible();
}

test("every prerendered route contains substantive feature content", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const route of pages) {
    await page.goto(route.path);
    await expectSubstantiveContent(page, route, "prerendered");
  }
  await context.close();
});

interface StyleProbe {
  locate: (page: Page) => Locator;
  styles: Record<string, string>;
}

// Every probe pins a style that only the feature's own remote stylesheet
// declares, so it can pass only while that CSS reaches the browser without any
// federated JavaScript. Keying both tables by the shared contract's own route
// and pane names is what keeps a new route or pane from shipping unprobed.
const routeStyling: Record<RoutePath, StyleProbe> = {
  "": {
    locate: (page) =>
      page
        .getByRole("region", { name: "Areas of work" })
        .getByRole("article")
        .first(),
    styles: { "text-align": "center" },
  },
  bio: {
    locate: (page) => page.getByRole("heading", { name: "Optimizing Life" }),
    styles: { "text-align": "center", color: "rgb(255, 255, 255)" },
  },
  research: {
    locate: (page) => page.getByRole("heading", { name: "Research Works" }),
    styles: { "font-family": "Georgia, serif", color: "rgb(255, 255, 255)" },
  },
  software: {
    locate: (page) =>
      page
        .getByRole("img", { name: "Python Tools for Working with Data logo" })
        .first(),
    styles: { width: "48px", "object-fit": "contain" },
  },
  courses: {
    locate: (page) => page.getByRole("heading", { name: "Courses" }),
    styles: { "font-family": "Georgia, serif", color: "rgb(255, 255, 255)" },
  },
};

// Home composes these panes, so its document carries their CSS too; each pane
// also owns a standalone prerendered document that links the same stylesheet.
const paneStyling: Record<HomePaneRemote, StyleProbe> = {
  "home-carousel": {
    locate: (page) => page.getByRole("region", { name: "Featured work" }),
    styles: { overflow: "hidden", color: "rgb(255, 255, 255)" },
  },
  "home-cards": {
    locate: (page) => page.getByRole("region", { name: "Areas of work" }),
    styles: { display: "grid" },
  },
  "home-story": {
    locate: (page) => page.getByRole("heading", { name: "Who am I?" }),
    styles: { "font-family": "Georgia, serif" },
  },
  "home-contact": {
    locate: (page) =>
      page.getByRole("heading", { name: "Let’s build something useful." }),
    styles: { "font-family": "Georgia, serif" },
  },
  timeline: {
    locate: (page) =>
      page.getByRole("heading", { name: "Educated and Experienced" }),
    styles: { "font-family": "Georgia, serif", "font-weight": "400" },
  },
  skills: {
    locate: (page) => page.getByRole("heading", { name: "Skilled in…" }),
    styles: { "font-weight": "400" },
  },
  // Awards resolves its data after hydration, so both prerendered documents
  // show its skeleton; that fallback still has to paint styled.
  awards: {
    locate: (page) => page.getByRole("status", { name: "Loading awards" }),
    styles: { display: "grid", overflow: "hidden" },
  },
};

async function expectStyling(page: Page, probe: StyleProbe, label: string) {
  const target = probe.locate(page);
  await expect(target, label).toBeVisible();
  for (const [property, value] of Object.entries(probe.styles))
    await expect(target, `${label} ${property}`).toHaveCSS(property, value);
}

// llmlint: ignore-block[changed_behavior_has_e2e] A prerendered document has only its prerendered state: the empty, loading, and error states are reached through query parameters that client-mount, so they cannot exist with JavaScript disabled. Those states keep their happy/empty/loading/error coverage on both render paths in the per-feature specs with JavaScript enabled, where each remote's CSS still arrives with its own JavaScript.
test("every prerendered route paints its remote styling with JavaScript disabled", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const route of pages) {
    await page.goto(route.path);
    await expectStyling(page, routeStyling[route.path], `/${route.path}`);
  }
  await context.close();
});

test("every prerendered home pane paints its own styling with JavaScript disabled through both render paths", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const pane of homePanes()) {
    const probe = paneStyling[pane.remote];
    await page.goto(pane.host);
    await expectStyling(page, probe, `${pane.remote} host-composed`);
    await page.goto(pane.standalone);
    await expectStyling(page, probe, `${pane.remote} standalone`);
  }
  await context.close();
});
// llmlint: ignore-end[changed_behavior_has_e2e]

// The shared design-system palette reaches a visitor through the chrome the
// shell paints with it, so the header is where those values are asserted.
test("the site header paints the shared theme", async ({ page }) => {
  await page.goto("");
  await expect(page.getByRole("banner")).toHaveCSS(
    "background-color",
    "rgb(36, 40, 44)",
  );
  await expect(page.getByRole("banner")).toHaveCSS(
    "color",
    "rgb(255, 255, 255)",
  );
});

test("navigation works with the keyboard", async ({ page }) => {
  await page.goto("");
  await page.getByRole("link", { name: "Bio", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/bio$/);
  await expect(
    page.getByRole("heading", { name: "Optimizing Life" }),
  ).toBeVisible();
});

test("leaf routes reuse prerendered DOM without hydration warnings and navigate as an SPA", async ({
  browser,
}) => {
  for (const route of pages.filter(({ path }) => path)) {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));

    // llmlint: ignore-block[tests_mirror_real_usage] The two claims this journey turns on — that the router owns the document before the click, and that the click never left it — have no user-visible form: the DOM is prerendered identically either way, so a visitor and a locator alike see the same page hydrated or not. Counting the router's preload of Home and the browser's navigation requests is the only way to state them. Every navigation below is the real header link driven by real hover and click, and every other assertion reads the page through roles and accessible names.
    // Entering at a leaf route leaves Home's remote deferred, so the router's
    // preload of it is an event this page has not raised yet — which is what
    // makes it usable as the barrier below.
    let homeRequests = 0;
    page.on("request", (request) => {
      if (/\/remotes\/home\//.test(request.url())) homeRequests += 1;
    });

    await page.goto(`${route.path}#main-content`, { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: route.heading }),
    ).toBeVisible();
    await expect(page.getByRole("main")).toBeFocused();
    expect(errors).toEqual([]);

    // Nothing asserted above reports that the router owns the document: the
    // heading and the focused main are prerendered, and `networkidle` reports
    // the network rather than the main thread. Clicking straight from here
    // decides a race the browser wins on a loaded runner, following the href
    // for real. Wait for Home's preload — which only a hydrated listener can
    // raise — and the click that follows is the SPA transition this asserts on.
    const home = await hoverUntilRemoteRequested(
      page,
      "Home",
      () => homeRequests > 0,
    );

    let documentRequests = 0;
    page.on("request", (request) => {
      if (request.isNavigationRequest()) documentRequests += 1;
    });
    await home.click();
    await expect(page).toHaveURL(/nick-derobertis-site\/$/);
    // The route's own link needs no second barrier: the click above stayed in
    // the document, so the router that served it is still the one running.
    await page.getByRole("link", { name: route.link, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${route.path}$`));
    expect(documentRequests).toBe(0);
    // llmlint: ignore-end[tests_mirror_real_usage]
    await page.close();
  }
});

test("query-only route states client-mount without hydration warnings", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("research?research-scenario=empty", {
    waitUntil: "networkidle",
  });
  await expect(
    page.getByRole("heading", { name: "No research projects yet" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

// Hydrating a prerendered document and throwing it away to client-render the
// same page produce identical output, so the only way to tell them apart is to
// watch whether the prerendered main landmark survives: client rendering
// empties the application root, taking the landmark with it. The observer is
// installed before the shell's deferred entry script runs.
const landmarkRemovalKey = "__prerenderedMainRemovals";

// llmlint: ignore-block[tests_mirror_real_usage] Hydration and replacement produce the same visible page, so preserving the prerendered DOM identity—the explicit acceptance criterion—cannot be distinguished through user-visible output. This helper observes only removal of the accessible main landmark; route content is still asserted through roles below.
async function watchPrerenderedMain(page: Page) {
  // llmlint: ignore-block[e2e_uses_accessible_selectors] A MutationObserver receives detached nodes, which Playwright's role-based locators cannot reach by definition; matching the main landmark element is the closest available equivalent. Every assertion about what the visitor sees still uses getByRole.
  await page.addInitScript((key: string) => {
    Reflect.set(window, key, 0);
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.removedNodes)
          if (
            node instanceof Element &&
            (node.matches("main") || node.querySelector("main"))
          )
            Reflect.set(window, key, Number(Reflect.get(window, key)) + 1);
    }).observe(document, { childList: true, subtree: true });
  }, landmarkRemovalKey);
  // llmlint: ignore-end[e2e_uses_accessible_selectors]
  return () =>
    page.evaluate(
      (key: string) => Number(Reflect.get(window, key)),
      landmarkRemovalKey,
    );
}
// llmlint: ignore-end[tests_mirror_real_usage]

// The mirror image of the same ambiguity, at the standalone boundary. A remote's
// own document is served as one prerendered element inside the application root
// compose writes, and its entry mounts with `createRoot` rather than hydrating,
// so the bundle having run is exactly what removes that element. Counting those
// removals is what tells the two render states apart on a page whose content is
// the same either way.
const remoteRootRemovalKey = "__prerenderedRemoteRootRemovals";

// llmlint: ignore-block[tests_mirror_real_usage] Reading a remote's prerendered document and watching its bundle render the same page over it produce identical output, so the prerendered DOM's fate cannot be read through user-visible output. This helper observes only removals from the remote's application root; what the page shows is still asserted through roles.
async function watchPrerenderedRemoteRoot(page: Page) {
  // llmlint: ignore-block[e2e_uses_accessible_selectors] A MutationObserver reports the container a node was removed from, which no role-based locator addresses; the application root compose writes is the only handle on it. Every assertion about what the visitor sees still uses getByRole.
  await page.addInitScript((key: string) => {
    Reflect.set(window, key, 0);
    new MutationObserver((records) => {
      for (const record of records)
        if (
          record.target instanceof Element &&
          record.target.matches("#root[data-prerendered-remote]")
        )
          Reflect.set(
            window,
            key,
            Number(Reflect.get(window, key)) + record.removedNodes.length,
          );
    }).observe(document, { childList: true, subtree: true });
  }, remoteRootRemovalKey);
  // llmlint: ignore-end[e2e_uses_accessible_selectors]
  return () =>
    page.evaluate(
      (key: string) => Number(Reflect.get(window, key)),
      remoteRootRemovalKey,
    );
}
// llmlint: ignore-end[tests_mirror_real_usage]

// Each leaf route owns a view-override parameter, and every one of them is
// reachable from search, social, and email with tracking parameters attached.
const leafRoutes = pages.flatMap((route) =>
  route.emptyView ? [{ ...route, emptyView: route.emptyView }] : [],
);

for (const route of leafRoutes) {
  test(`${route.path} reached with a tracking parameter hydrates its prerendered document`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    const removedMainLandmarks = await watchPrerenderedMain(page);

    await page.goto(`${route.path}?utm_source=newsletter&fbclid=abc123`, {
      waitUntil: "networkidle",
    });
    await expect(
      page.getByRole("heading", { name: route.heading, exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("banner")).toBeVisible();
    // llmlint: ignore[tests_mirror_real_usage] A zero removal count is the identity proof that the prerendered main landmark was hydrated; the resulting page is visibly identical if React replaces it.
    expect(await removedMainLandmarks()).toBe(0);
    expect(errors).toEqual([]);
  });

  test(`${route.path} reached with a view override client-renders that view`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    const removedMainLandmarks = await watchPrerenderedMain(page);

    await page.goto(
      `${route.path}?${route.emptyView.query}&utm_source=newsletter`,
      { waitUntil: "networkidle" },
    );
    await expect(
      page.getByRole("heading", { name: route.emptyView.heading, exact: true }),
    ).toBeVisible();
    // The route's own page is an article named by its heading; no record it
    // would list — a card, a pane — is rendered in the empty view.
    await expect(
      page
        .getByRole("article")
        .filter({ hasNot: page.getByRole("heading", { level: 1 }) }),
    ).toHaveCount(0);
    // The static document holds the default view, so an override is only
    // reachable by replacing it.
    // llmlint: ignore[tests_mirror_real_usage] A positive removal count proves the intentionally different view replaced the prerendered landmark; visible empty-state assertions alone cannot distinguish replacement from hydration.
    expect(await removedMainLandmarks()).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
}

test("Home reuses prerendered content without hydration warnings", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("", { waitUntil: "networkidle" });
  await expect(
    page.getByRole("heading", {
      name: "Serial Founder & Full-Stack Software Engineer",
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Who am I?", { exact: false }).first(),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
// The five routes are prerendered by five routers in one build process, so a
// route served another router's leftover SSR state would still paint but could
// not be hydrated onto: the main landmark would be replaced, or the console
// would carry a hydration error. Home is here because no other journey asserts
// its hydration identity.
test("every prerendered route hydrates onto the render its own router produced", async ({
  browser,
}) => {
  const noScript = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await noScript.newPage();
  for (const route of pages) {
    await staticPage.goto(route.path);
    await expect(
      staticPage.getByRole("heading", { name: route.heading }),
      `${route.link} without JavaScript`,
    ).toBeVisible();
    await expectSubstantiveContent(staticPage, route, "without JavaScript");
  }
  await noScript.close();

  for (const route of pages) {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    const removedMainLandmarks = await watchPrerenderedMain(page);

    await page.goto(route.path, { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: route.heading }),
      `${route.link} hydrated`,
    ).toBeVisible();
    await expectSubstantiveContent(page, route, "hydrated");
    // llmlint: ignore[tests_mirror_real_usage] Adopting the prerendered DOM and replacing it with the same content are visibly identical, so the removal count is the only form this route-owned-SSR-state claim has; every other assertion here reads the page through roles and text.
    expect(await removedMainLandmarks(), `${route.link} hydrated`).toBe(0);
    expect(errors, `${route.link} hydrated`).toEqual([]);
    await page.close();
  }
});

// The same routes through their other boundary: each is also published as the
// standalone document its own remote prerenders, by the remote fragment entry
// rather than the shell's five-router loop. That document is the visitor's whole
// page without JavaScript and a first paint with it — every remote's entry
// mounts with `createRoot`, discarding it and rendering the page again — so
// driving both states is what keeps a route from being provable through only one
// of the two build steps that write it. Home's prerendered document holds only
// the slots its child remotes are federated into once its bundle runs, which is
// why it carries no landmark of its own to read without JavaScript.
const routeRemotes = pages.map((route) => ({
  ...route,
  remote: remoteContract(route.path === "" ? "home" : route.path),
}));

test("every route's standalone remote serves its own render and then renders over it", async ({
  browser,
}) => {
  const noScript = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await noScript.newPage();
  for (const route of routeRemotes.filter(({ path }) => path)) {
    const { link, remote } = route;
    await staticPage.goto(remote.standalone);
    await expect(
      staticPage.getByRole(remote.role, { name: remote.name }),
      `${link} standalone without JavaScript`,
    ).toBeVisible();
    // The route's own remote prerenders this document, so it owes the same CV
    // content the shell's composed document does: a remote that renders one
    // entry of its domain is only caught here.
    await expectSubstantiveContent(
      staticPage,
      route,
      "standalone without JavaScript",
    );
  }
  await noScript.close();

  for (const route of routeRemotes) {
    const { link, remote } = route;
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    const removedRootChildren = await watchPrerenderedRemoteRoot(page);

    await page.goto(remote.standalone, { waitUntil: "networkidle" });
    await expect(
      page.getByRole(remote.role, { name: remote.name }),
      `${link} standalone with JavaScript`,
    ).toBeVisible();
    await expectSubstantiveContent(page, route, "standalone with JavaScript");
    // llmlint: ignore[tests_mirror_real_usage] The prerendered document and the one the bundle renders over it are visibly identical, so this removal count is the only form the claim that the remote's own bundle took the page over has; every other assertion here reads the page through roles.
    expect(
      await removedRootChildren(),
      `${link} standalone with JavaScript`,
    ).toBeGreaterThan(0);
    expect(errors, `${link} standalone with JavaScript`).toEqual([]);
    await page.close();
  }
});

test("the static 404 is intentional and the router recovers unknown routes", async ({
  browser,
  page,
}) => {
  const noScript = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await noScript.newPage();
  await staticPage.goto("missing");
  await expect(
    staticPage.getByRole("heading", { name: "Loading requested page" }),
  ).toBeVisible();
  await noScript.close();

  await page.goto("missing");
  await expect(page).toHaveURL(/nick-derobertis-site\/?$/);
  await expect(
    page.getByRole("heading", {
      name: "Serial Founder & Full-Stack Software Engineer",
    }),
  ).toBeVisible();
});

// A route loader is the only place the running site fetches a CV domain, and it
// is reached by navigating into a route: a direct load hydrates the payload the
// prerender already baked in and asks the data host for nothing. Both ways a
// served domain can be unusable have to leave the visitor with that route's own
// recovery panel rather than a blank pane or a thrown error, on every route
// that loads a domain.
// llmlint: ignore-block[changed_behavior_has_e2e,e2e_not_mocked,tests_mirror_real_usage] A visitor reaches these states when the data host is degraded, and a host that is up and serving valid bytes cannot be asked to degrade: forcing the served status and body at the transport is the only way to put a real browser into the state under test. What is steered is the remote data host — the far side of the boundary, and the boundary these loaders exist to guard — not any part of the site. The artifact under test is the real one throughout: the composed shell, its router, its loaders, and every route remote are the deployed bytes, driven by real navigation and asserted through roles and accessible names. preload.spec.ts steers the same boundary the same way.
const schemaRejectingBody = '[{"name":"not what the CV publishes"}]';

// A route that never asked the data host renders exactly like one the host
// answered well, so this is what the barrier below says apart.
const usableAnswerMessage =
  "the route's own request was answered with usable data, so any recovery panel below is not one this site had to show";

const unusableDomains: readonly {
  name: string;
  serve: (route: Route) => Promise<void>;
  /** How the steered answer reads on the wire, once the route has asked for it. */
  expectUnusable: (response: Response) => Promise<void>;
}[] = [
  {
    // A cache or gateway can answer a failed request with the last payload it
    // held, so the status is the only thing saying this is not the answer.
    name: "answers a failed request with the payload it last held",
    serve: async (route: Route) =>
      route.fulfill({ response: await route.fetch(), status: 503 }),
    expectUnusable: async (response: Response) => {
      expect(response.status(), usableAnswerMessage).toBe(503);
    },
  },
  {
    name: "answers with a body the CV schema rejects",
    serve: (route: Route) =>
      route.fulfill({
        body: schemaRejectingBody,
        contentType: "application/json",
        status: 200,
      }),
    expectUnusable: async (response: Response) => {
      expect(await response.text(), usableAnswerMessage).toBe(
        schemaRejectingBody,
      );
    },
  },
];

const loadedRoutes: readonly {
  detail: string;
  domain: string;
  heading: string;
  link: string;
  path: string;
}[] = [
  {
    detail:
      "The research collection could not be loaded. Please try again later.",
    domain: "research",
    heading: "Research is unavailable",
    link: "Research",
    path: "research",
  },
  {
    detail: "Please try again later.",
    domain: "software_projects",
    heading: "Software projects are unavailable",
    link: "Software",
    path: "software",
  },
  {
    detail: "Please try again later.",
    domain: "courses",
    heading: "Courses are unavailable",
    link: "Courses",
    path: "courses",
  },
];

/**
 * Enters the site on a document the router already owns, by way of the /story
 * redirect. Nothing is prerendered at /story, so reaching Bio is the running
 * shell having redirected there, and the header links it renders are the
 * router's. Entering on a prerendered document instead leaves those links
 * ordinary anchors until hydration lands: a click that arrives first is a
 * document request for the route, which serves the payload the prerender baked
 * in and never asks the data host anything. preload.spec.ts enters the same way
 * for the same reason.
 */
async function openRunningShell(page: Page) {
  await page.goto("story", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/bio$/);
  await expect(
    page.getByRole("heading", { name: "Optimizing Life" }),
  ).toBeVisible();
}

for (const route of loadedRoutes)
  for (const served of unusableDomains)
    test(`${route.link} recovers when the data host ${served.name}`, async ({
      page,
    }) => {
      // Steer the data host before the document that navigates through it, so
      // no part of this journey turns on when the interception was installed
      // relative to a load.
      await page.route(
        `**/cv-data/domains/${route.domain}.json*`,
        served.serve,
      );
      await openRunningShell(page);

      // Hold at this route's own request to the data host and read the answer
      // it got, so what follows asserts a recovery the site had to perform
      // rather than one nothing ever asked it for.
      const answered = page.waitForResponse(
        (response: Response) =>
          new URL(response.url()).pathname.endsWith(
            `/cv-data/domains/${route.domain}.json`,
          ),
        { timeout: 15_000 },
      );
      await page.getByRole("link", { name: route.link, exact: true }).click();
      await served.expectUnusable(await answered);

      await expect(page).toHaveURL(
        new RegExp(`nick-derobertis-site/${route.path}$`),
      );
      await expect(
        page.getByRole("heading", { name: route.heading }),
      ).toBeVisible();
      await expect(page.getByText(route.detail).first()).toBeVisible();
      await expect(page.getByRole("banner")).toBeVisible();
    });
// llmlint: ignore-end[changed_behavior_has_e2e,e2e_not_mocked,tests_mirror_real_usage]

// Home's widest pane must not widen the shell's layout with it: the timeline's
// min-content width once set the composed grid's, so a visitor at 768px
// scrolled sideways about 20px past the site.
for (const width of [375, 768, 1280])
  test(`Home composed in the shell has no horizontal overflow at ${width}px`, async ({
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
