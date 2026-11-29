import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  type HomePaneRemote,
  type RemoteContract,
  remoteContract,
  type StatefulPaneRemote,
  statefulHomePane,
} from "./site-contract.ts";

/**
 * Both boundaries every Home pane renders through: its own published document,
 * and the Home page that composes it.
 */
export function paneRenderPaths(pane: RemoteContract) {
  return [
    { name: "standalone", url: pane.standalone },
    { name: "host-composed", url: pane.host },
    // Const assertion, not a cast: it only narrows to the literal values written here, so callers index a fixed tuple.
  ] as const;
}

const viewports = [
  { name: "mobile", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
  // Const assertion, not a cast: it only narrows to the literal values written here, so callers index a fixed tuple.
] as const;

/**
 * Registers the journeys one Home pane owns: its happy path, its skeleton, its
 * empty and error states, and its layout at each breakpoint, through both of
 * its render paths.
 */
export function homePaneJourneys(remote: StatefulPaneRemote): void {
  const pane = statefulHomePane(remote);
  for (const path of paneRenderPaths(pane)) {
    test(`${remote} happy path is accessible ${path.name}`, async ({
      page,
    }) => {
      await page.goto(path.url);
      await expect(
        page.getByRole(pane.role, { name: pane.name }),
      ).toBeVisible();
    });

    test(`${remote} loading state shows its skeleton ${path.name}`, async ({
      page,
    }) => {
      await page.goto(`${path.url}?state=loading`);
      await expect(
        page.getByRole("status", { name: pane.loadingName, exact: true }),
      ).toBeVisible();
    });

    for (const [state, message] of Object.entries(pane.states))
      test(`${remote} ${state} state is visible ${path.name}`, async ({
        page,
      }) => {
        await page.goto(`${path.url}?state=${state}`);
        await expect(
          page.getByRole("status").filter({ hasText: message }),
        ).toBeVisible();
      });

    for (const viewport of viewports)
      test(`${remote} fits the ${viewport.name} breakpoint ${path.name}`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await page.goto(path.url);
        const locator = page.getByRole(pane.role, { name: pane.name });
        await expect(locator).toBeVisible();
        const box = await locator.boundingBox();
        expect(box?.x).toBeGreaterThanOrEqual(0);
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
          viewport.width + 1,
        );
      });
  }
}

/** Where one pane's data reaches the browser, and what it shows once it has. */
export interface PaneData {
  /** The requests that may carry the data: a remote's scripts, or a fetch. */
  url: string;
  /** Text only the response carrying the pane's data contains. */
  marker: string;
  /** What the pane shows once its data arrives, and must not show before. */
  content: (page: Page) => Locator;
  /** The pane's own image, which must not be shown before its data either. */
  image?: (page: Page) => Locator;
}

/**
 * Holds every response matching `data` that carries its marker until
 * `release` is called. Nothing is stubbed: each response is the server's own,
 * delivered late, so the pane runs exactly as it would on a slow network.
 */
export async function holdPaneData(
  page: Page,
  data: Pick<PaneData, "url" | "marker">,
) {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held = 0;
  // llmlint: ignore-block[e2e_not_mocked] This delays the server's own response until the journey releases it and fulfils it with that response's bytes unchanged; nothing is stubbed. Holding data in flight is the only way a browser can observe a pane's loading state.
  await page.route(data.url, async (route) => {
    // The documents themselves carry the prerendered content; only the
    // scripts and fetches that deliver it to the client render are held.
    if (route.request().resourceType() === "document")
      return await route.continue();
    const response = await route.fetch();
    const body = await response.body();
    if (body.includes(data.marker)) {
      held += 1;
      await released;
    }
    await route.fulfill({ response, body });
  });
  // llmlint: ignore-end[e2e_not_mocked]
  return { release, held: () => held };
}

/**
 * Registers the journey that holds one Home pane's data in flight through both
 * render paths: the pane shows its skeleton, busy to assistive technology,
 * with none of its content or image, then replaces it with the content once
 * the data arrives.
 */
export function heldDataJourneys(remote: HomePaneRemote, data: PaneData) {
  const pane = remoteContract(remote);
  for (const path of paneRenderPaths(pane))
    test(`${remote} shows its skeleton until its data arrives ${path.name}`, async ({
      page,
    }) => {
      const hold = await holdPaneData(page, data);
      // Any query takes the client render path: the prerendered document
      // would otherwise already carry the content the data delivers.
      await page.goto(`${path.url}?held-data`, {
        waitUntil: "domcontentloaded",
      });
      const skeleton = page.getByRole("status", {
        name: pane.loadingName,
        exact: true,
      });
      await expect(skeleton).toBeVisible();
      await expect(skeleton).toHaveAttribute("aria-busy", "true");
      await expect.poll(hold.held).toBeGreaterThan(0);
      await expect(data.content(page)).toHaveCount(0);
      if (data.image) await expect(data.image(page)).toHaveCount(0);

      hold.release();

      await expect(data.content(page).first()).toBeVisible();
      if (data.image) await expect(data.image(page).first()).toBeVisible();
      await expect(skeleton).toHaveCount(0);
    });
}
