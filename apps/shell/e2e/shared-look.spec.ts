import { expect, test } from "@playwright/test";
import { designTokens } from "@site/design-system/tokens";
import { offTokenStyles, remoteContract, siteRoutes } from "@site/e2e-harness";
import { routeErrorViews } from "./render-paths";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design (CLAUDE.md, Journeys): `shell:e2e` depends on `shell:prerender`, so
// each route below is the composed production artifact a visitor receives.

// The refreshed look is set once, in @site/design-system, and every route's
// header and design-system primitives paint it: each resolves its font, base
// size, text and background colours and corner radius to a refreshed token's
// value, so a remote painting one with its own value fails here, and so does a
// token left at the value it had before the refresh. Each remote's own
// standalone document is held to the same tokens by that remote's e2e target,
// through standaloneLookTests.

const routes = siteRoutes().map((route) => {
  const remote = remoteContract(route.path === "" ? "home" : route.path);
  return {
    ...route,
    states: [
      { name: "happy", query: "" },
      ...(route.emptyView
        ? [{ name: "empty", query: `?${route.emptyView.query}` }]
        : []),
      ...(remote.loadingQuery
        ? [{ name: "loading", query: `?${remote.loadingQuery}` }]
        : []),
      { name: "error", query: `?${routeErrorViews[route.path].query}` },
    ],
  };
});

for (const route of routes)
  for (const state of route.states)
    test(`/${route.path} (${state.name}) paints its header and primitives with the refreshed tokens`, async ({
      page,
    }) => {
      await page.goto(`${route.path}${state.query}`, {
        waitUntil: "networkidle",
      });
      await expect(page.getByRole("banner")).toBeVisible();
      if (state.name === "happy")
        await expect(
          page.getByRole("heading", { name: route.heading }).first(),
        ).toBeVisible();
      if (state.name === "error")
        await expect(
          page.getByText(routeErrorViews[route.path].text).first(),
        ).toBeVisible();
      const { tokens, findings, counts, unstyled } = await offTokenStyles(page);
      for (const [token, { page: resolved, refreshed }] of Object.entries(
        tokens,
      ))
        expect(resolved, token).toBe(refreshed);
      expect(Object.keys(tokens)).toEqual(Object.keys(designTokens));
      expect(unstyled).toEqual([]);
      expect(counts.header).toBe(1);
      // The header's classes are the layout's own, so each is held to the
      // links a visitor reaches there: a renamed class finds none of them.
      const banner = page.getByRole("banner");
      expect(counts["nav link"]).toBe(
        await banner
          .getByRole("navigation", { name: "Primary" })
          .getByRole("link")
          .count(),
      );
      expect(counts["contact link"]).toBe(
        await banner
          .getByRole("list", { name: "Contact" })
          .getByRole("link")
          .count(),
      );
      expect(counts["nav link"]).toBe(siteRoutes().length);
      expect(counts["contact link"]).toBeGreaterThan(0);
      if (state.name === "happy") expect(counts.PageShell).toBeGreaterThan(0);
      expect(findings.map(({ problem }) => problem)).toEqual([]);
    });
