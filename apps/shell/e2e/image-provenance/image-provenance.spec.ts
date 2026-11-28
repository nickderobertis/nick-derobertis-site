import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { remoteContract } from "@site/e2e-harness";
import {
  checkRendered,
  collectRendered,
  committedDerivativeHashes,
  type PaneRoots,
  type PendingEntry,
  type Rendered,
  readPending,
  recordImageResponses,
} from "./checker";

// Every image a visitor is shown, on every route the shell composes, must be a
// derivative of an original the live site had. The derivatives are read from
// the tree, so an image an owner declares tomorrow needs no edit here; the
// stand-ins the redesign has still to replace are listed per route under
// pending/, and each list may only shrink.

const routes = [
  { path: "", pending: "home" },
  { path: "bio", pending: "bio" },
  { path: "research", pending: "research" },
  { path: "software", pending: "software" },
  { path: "courses", pending: "courses" },
] as const;

const viewports = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 375, height: 812 },
] as const;

const derivatives = committedDerivativeHashes();

/**
 * The element each named pane renders as its root inside Home: the ancestor
 * of its contract landmark that the Home host composes directly into its
 * `home-main` shell (apps/home/src/page.tsx).
 */
async function homeRoots(page: Page): Promise<PaneRoots> {
  const roots: PaneRoots = {};
  for (const remote of ["home-cards", "home-contact"] as const) {
    const { role, name } = remoteContract(remote);
    const landmark = await page
      .getByRole(role, { name, exact: true })
      .elementHandle();
    if (!landmark) throw new Error(`Home rendered no ${remote} landmark`);
    const root = await landmark.evaluateHandle((element) => {
      let node: Element = element;
      while (node.parentElement && !node.parentElement.matches(".home-main"))
        node = node.parentElement;
      return node;
    });
    roots[remote] = root.asElement() ?? undefined;
  }
  return roots;
}

/** Scrolls to the end the way a reader does, so every lazy image loads. */
async function readToTheEnd(page: Page) {
  for (let step = 0; step < 60; step += 1) {
    const atEnd = await page.evaluate(
      () =>
        window.scrollY + window.innerHeight >= document.body.scrollHeight - 1,
    );
    if (atEnd) break;
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(75);
  }
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() =>
    [...document.images].every((image) => image.complete),
  );
}

for (const viewport of viewports)
  for (const route of routes)
    test(`/${route.path} renders only derivatives of declared originals at ${viewport.width}x${viewport.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      const pending: PendingEntry[] = readPending(
        join(import.meta.dirname, "pending", `${route.pending}.json`),
      );
      const responses = recordImageResponses(page);
      await page.goto(route.path);
      await page.waitForLoadState("networkidle");
      const homeRoute = route.path === "";
      const rendered: Rendered[] = [];
      const collect = async () =>
        rendered.push(
          ...(await collectRendered(page, {
            pending,
            roots: homeRoute ? await homeRoots(page) : {},
          })),
        );

      if (homeRoute) {
        // Every slide the carousel shows, each through its own control.
        const carousel = page.getByRole("region", { name: "Featured work" });
        const first = await carousel
          .getByRole("heading", { level: 1 })
          .textContent();
        for (let slide = 0; slide < 12; slide += 1) {
          await collect();
          await carousel
            .getByRole("button", { name: "Next featured story" })
            .click();
          await page.waitForLoadState("networkidle");
          if (
            (await carousel
              .getByRole("heading", { level: 1 })
              .textContent()) === first
          )
            break;
        }
      }
      await readToTheEnd(page);
      await collect();

      const failures = await checkRendered({
        page,
        route: `/${route.path} at ${viewport.width}x${viewport.height}`,
        rendered,
        responses,
        derivatives,
        pending,
        homeRoute,
      });
      expect([...new Set(failures)]).toEqual([]);
    });
