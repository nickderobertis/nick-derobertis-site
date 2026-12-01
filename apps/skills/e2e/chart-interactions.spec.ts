import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { contrastViolations } from "@site/e2e-harness";
import { z } from "zod";
import { live } from "./live-snapshot";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design, as CLAUDE.md's Journeys section records: `skills:e2e` depends on
// the production prerender, and scripts/serve/serve-e2e.mjs serves those built
// bytes, so every journey here drives the bundle a visitor receives.

// The sunburst's interactions, as the live chart offers them: clicking or
// tapping a segment zooms into it at every level and the centre zooms back
// out, animated unless reduced motion is asked for; every segment carries its
// name where it fits; the hover label sits beside its segment in its colour; a
// tap shows the tapped segment's facts; the toolbar saves a PNG and turns the
// hover label off and on; and the info marker opens a styled tooltip. Every
// segment also stays reachable from the keyboard, with a visible focus ring.

const renderPaths = [
  { name: "host-composed", url: "" },
  { name: "standalone remote", url: "remotes/skills/" },
];

const desktop = { width: 1280, height: 800 };
const phone = { width: 375, height: 812 };

/** The three levels every zoom journey goes down, from the top of the tree. */
const DEEP_PATH = [
  "Programming",
  "Software Development",
  "Back-End Development",
];

function chart(page: Page) {
  return page.getByRole("img", { name: "Skills sunburst chart" });
}

/** The keyboard's buttons, one per segment the chart is drawing, in its order. */
function segmentButtons(page: Page) {
  return page
    .getByRole("group", { name: "Chart segments" })
    .getByRole("button");
}

function stats(page: Page) {
  return page.getByRole("complementary", { name: "Skill stats" });
}

/**
 * The shape the chart draws for each segment, in the order of the segments'
 * keyboard buttons, for the checks that read drawn geometry.
 */
function drawnShapes(page: Page) {
  // llmlint: ignore[e2e_uses_accessible_selectors] A segment is a drawn shape inside the one chart image, so it has no role or accessible name of its own; its accessible route is the keyboard button at the same index, and only geometry probes read the shape itself.
  return chart(page).locator("g > path");
}

/**
 * `value`, failing the journey with `what` was missing when the page has no
 * such thing, rather than carrying a missing value on into later steps.
 */
function defined<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined)
    throw new Error(`The page has no ${what}`);
  return value;
}

/** The accessible names of the segments the chart is drawing now. */
async function viewLabels(page: Page): Promise<string[]> {
  return segmentButtons(page).evaluateAll((buttons) =>
    buttons.map((button) => button.getAttribute("aria-label") ?? ""),
  );
}

/** A segment's name, without the level or category count its label adds. */
function nameOf(label: string) {
  return label.replace(/( category, \d+ skills|, level \d)$/, "");
}

/**
 * The names the chart should draw zoomed along `path`: the zoomed node, then
 * its children as the committed snapshot of the live site's tree lists them.
 */
function liveView(path: readonly string[]): string[] {
  return path
    .slice(-1)
    .concat(
      live.rows
        .filter(
          (row) =>
            row.length === path.length + 1 &&
            path.every((name, index) => row[index] === name),
        )
        .flatMap((row) => row.slice(path.length)),
    );
}

/**
 * The zoomed node first, then its children. Siblings of equal level may be
 * listed in either order, as the live site's own order between them is not
 * the CV's, so the children are compared as a set.
 */
function sameView(names: readonly string[]) {
  return [names[0]].concat(names.slice(1).sort());
}

async function expectView(page: Page, path: readonly string[]) {
  await expect
    .poll(async () => sameView((await viewLabels(page)).map(nameOf)))
    .toEqual(path.length ? sameView(liveView(path)) : expect.any(Array));
  if (path.length === 0) {
    await expect(segmentButtons(page)).toHaveCount(209);
    return;
  }
  // The zoomed node is the centre, and the chart says so.
  await expect(
    page.getByText(`${path[path.length - 1]} expanded.`, { exact: false }),
  ).toBeVisible();
  // Labels are written once the zoom lands, so the centre's name is the sign
  // the view is at rest.
  await expect(
    chart(page).getByText(defined(path.at(-1), "zoomed node"), {
      exact: true,
    }),
  ).toBeVisible();
}

/**
 * A point well inside the drawn segment that `label` names, in the page's
 * pixels, read off the shape the browser actually drew, so a click or a tap
 * there lands on that segment and nothing else.
 */
async function pointIn(page: Page, label: string) {
  await chart(page).scrollIntoViewIfNeeded();
  const index = (await viewLabels(page)).indexOf(label);
  expect(index, label).toBeGreaterThanOrEqual(0);
  // llmlint: ignore[tests_mirror_real_usage] The point is read off the shape the browser drew, so the real pointer that follows lands on that segment and nothing else.
  return drawnShapes(page)
    .nth(index)
    .evaluate((path) => {
      if (!(path instanceof SVGPathElement))
        throw new Error("The segment is not drawn as a path");
      const box = path.getBBox();
      const inside = (x: number, y: number) =>
        path.isPointInFill(new DOMPoint(x, y));
      const points: [number, number][] = [];
      for (let i = 0; i < 60; i++)
        for (let j = 0; j < 60; j++) {
          const x = box.x + (box.width * (i + 0.5)) / 60;
          const y = box.y + (box.height * (j + 0.5)) / 60;
          if (
            inside(x, y) &&
            inside(x + 1.5, y) &&
            inside(x - 1.5, y) &&
            inside(x, y + 1.5) &&
            inside(x, y - 1.5)
          )
            points.push([x, y]);
        }
      const middle = points.reduce(
        (sum, point) => [
          sum[0] + point[0] / points.length,
          sum[1] + point[1] / points.length,
        ],
        [0, 0],
      );
      const nearest = points.reduce((best, point) =>
        Math.hypot(point[0] - middle[0], point[1] - middle[1]) <
        Math.hypot(best[0] - middle[0], best[1] - middle[1])
          ? point
          : best,
      );
      const matrix = path.getScreenCTM();
      if (!matrix) throw new Error("The segment is not drawn on screen");
      const screen = new DOMPoint(nearest[0], nearest[1]).matrixTransform(
        matrix,
      );
      return { x: screen.x, y: screen.y };
    });
}

async function labelFor(page: Page, name: string) {
  return defined(
    (await viewLabels(page)).find((label) => nameOf(label) === name),
    `segment named ${name}`,
  );
}

/** Zooms down `DEEP_PATH` and back out by its centre, asserting each level. */
async function zoomThreeLevels(
  page: Page,
  press: (x: number, y: number) => Promise<void>,
) {
  await expectView(page, []);
  for (const [index, name] of DEEP_PATH.entries()) {
    const depth = index + 1;
    const target = await labelFor(page, name);
    const at = await pointIn(page, target);
    await press(at.x, at.y);
    await expectView(page, DEEP_PATH.slice(0, depth));
  }
  for (let depth = DEEP_PATH.length - 1; depth >= 0; depth--) {
    const centre = defined((await viewLabels(page))[0], "centre segment");
    const at = await pointIn(page, centre);
    await press(at.x, at.y);
    await expectView(page, DEEP_PATH.slice(0, depth));
  }
}

for (const renderPath of renderPaths) {
  test.describe(`${renderPath.name} at 1280px`, () => {
    test.use({ viewport: desktop });

    test("zooms in by clicking a segment and out by clicking the centre, three levels deep", async ({
      page,
    }) => {
      await page.goto(renderPath.url);
      await zoomThreeLevels(page, (x, y) => page.mouse.click(x, y));
    });

    test("writes each name that fits on its segment, inside it, at the top and zoomed in", async ({
      page,
    }) => {
      await page.goto(renderPath.url);
      const top = await labelledSegments(page);
      // Every category is named on its wedge.
      for (const category of live.rows.filter((row) => row.length === 1))
        expect(top.labelled).toContain(category[0]);
      expect(top.labelled.length).toBeGreaterThan(100);
      expect(top.overflowing).toEqual([]);
      for (const name of top.labelled)
        await expect(
          chart(page).getByText(name, { exact: true }).first(),
        ).toBeVisible();

      await page
        .getByRole("button", { name: "Explore Programming category" })
        .click();
      await expectView(page, ["Programming"]);
      const zoomed = await labelledSegments(page);
      // Zoomed in, every segment has room for its name.
      expect(sameView(zoomed.labelled)).toEqual(
        sameView(liveView(["Programming"])),
      );
      expect(zoomed.overflowing).toEqual([]);
    });

    test("shows the hover label beside the hovered segment, in its colour, near the top and the bottom", async ({
      page,
    }) => {
      await page.goto(renderPath.url);
      const extremes = await topAndBottomSegments(page);
      const placed: { x: number; y: number }[] = [];
      for (const label of extremes) {
        const at = await pointIn(page, label);
        await page.mouse.move(at.x, at.y);
        await expect(stats(page)).toContainText(nameOf(label));
        const beside = await besideCheck(page, label);
        expect(beside.gap, label).toBeLessThanOrEqual(12);
        expect(beside.labelColour, label).toBe(beside.segmentColour);
        placed.push(beside.position);
      }
      // Not one fixed box: the label moved with the segment.
      expect(
        Math.abs((placed[0]?.y ?? 0) - (placed[1]?.y ?? 0)),
      ).toBeGreaterThan(200);
      await page.mouse.move(0, 0);
      await expect(stats(page)).toHaveCount(0);
    });

    test("animates the zoom over several frames, and switches in one with reduced motion", async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto(renderPath.url);
      const animated = await framesOfZoom(page, () =>
        page
          .getByRole("button", { name: "Explore Programming category" })
          .click(),
      );
      // The segment moved, and was drawn on the way between the two views.
      expect(animated.after).not.toBe(animated.before);
      expect(animated.between).not.toEqual([]);

      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(renderPath.url);
      const instant = await framesOfZoom(page, () =>
        page
          .getByRole("button", { name: "Explore Programming category" })
          .click(),
      );
      // The same move, made in one step with nothing drawn on the way.
      expect(instant.after).not.toBe(instant.before);
      expect(instant.between).toEqual([]);
    });

    test("zooms with the Explore and Zoom out buttons, by pointer and by keyboard", async ({
      page,
    }) => {
      await page.goto(renderPath.url);
      // Pointer.
      await page
        .getByRole("button", { name: "Explore Programming category" })
        .click();
      await expectView(page, ["Programming"]);
      const software = await pointIn(
        page,
        await labelFor(page, "Software Development"),
      );
      await page.mouse.click(software.x, software.y);
      await expectView(page, ["Programming", "Software Development"]);
      // One level out, not all the way.
      await page
        .getByRole("button", { name: "Zoom out from Software Development" })
        .click();
      await expectView(page, ["Programming"]);
      await page
        .getByRole("button", { name: "Zoom out from Programming" })
        .click();
      await expectView(page, []);

      // Keyboard: Enter zooms in, focus moves to the button that zooms out,
      // and Enter there returns focus to the category it left.
      const frameworks = page.getByRole("button", {
        name: "Explore Frameworks category",
      });
      await frameworks.focus();
      await page.keyboard.press("Enter");
      await expectView(page, ["Frameworks"]);
      const out = page.getByRole("button", {
        name: "Zoom out from Frameworks",
      });
      await expect(out).toBeFocused();
      await page.keyboard.press("Enter");
      await expectView(page, []);
      await expect(frameworks).toBeFocused();
    });

    test("downloads the chart as a PNG and turns the hover label off and back on", async ({
      page,
    }) => {
      await page.goto(renderPath.url);
      const saving = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "Download plot as a png" })
        .click();
      const download = await saving;
      expect(download.suggestedFilename()).toBe("skills-chart.png");
      const bytes = await readFile(await download.path());
      // A PNG's signature, then its header's width and height.
      expect([...bytes.subarray(0, 8)]).toEqual([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]);
      expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([
        1000, 1000,
      ]);
      await expect(
        page.getByText("Snapshot saved as skills-chart.png"),
      ).toBeVisible();
      // The notice is announced without adding a status, which is the pane's
      // loading state.
      await expect(page.getByRole("status")).toHaveCount(0);

      const toggle = page.getByRole("button", {
        name: "Show closest data on hover",
      });
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      const frameworks = await labelFor(page, "Frameworks");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      const at = await pointIn(page, frameworks);
      await page.mouse.move(at.x, at.y);
      await expect(stats(page)).toHaveCount(0);
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      await page.mouse.move(at.x, at.y + 1);
      await expect(stats(page)).toContainText("Frameworks");
    });

    test("says it is taking the snapshot, then that it could not, and saves it on a retry", async ({
      page,
    }) => {
      // llmlint: ignore-block[tests_mirror_real_usage,e2e_not_mocked] No user action can make a browser fail to encode a canvas, yet that error path is what tells a visitor their download did not happen, so the journey induces it here and then retries through the real toolbar. The failure is induced at the browser's own PNG encoder, the boundary the export hands its drawing to: the first encode answers with no image, as a browser does when it cannot encode a canvas, and every later one is the browser's real encoder. The toolbar, the serialisation, the image decode and the canvas drawing all run unchanged.
      await page.addInitScript(() => {
        const encode = HTMLCanvasElement.prototype.toBlob;
        let failures = 1;
        HTMLCanvasElement.prototype.toBlob = function (
          this: HTMLCanvasElement,
          done: BlobCallback,
          ...rest: [string?, number?]
        ) {
          if (failures > 0) {
            failures--;
            setTimeout(() => done(null));
            return;
          }
          encode.call(this, done, ...rest);
        };
      });
      // llmlint: ignore-end[tests_mirror_real_usage,e2e_not_mocked]
      // llmlint: ignore-block[tests_mirror_real_usage] The "Taking snapshot…" notice is a transient state that only controlled time makes observable: a real export finishes too quickly to read it, so the journey holds browser time with Playwright's clock just long enough to read the notice, then lets it run. Every user action and observation around it is real: pressing the download button, seeing the notice and then the failure message, and receiving the PNG file on the retry.
      // The page keeps real time while it loads; it is held just before the
      // download is pressed, so the failed encode's answer waits until the
      // journey lets time pass, and the notice a visitor sees while the
      // snapshot is taken stays on screen to be read.
      await page.clock.install();
      await page.goto(renderPath.url);
      const downloads: string[] = [];
      page.on("download", (download) => {
        downloads.push(download.suggestedFilename());
      });
      const save = page.getByRole("button", { name: "Download plot as a png" });

      await expect(save).toBeEnabled();
      await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
      await save.click();
      await expect(
        page.getByText("Taking snapshot…", { exact: true }),
      ).toBeVisible();
      await page.clock.runFor(100);
      await expect(
        page.getByText("The snapshot could not be taken", { exact: true }),
      ).toBeVisible();
      expect(downloads).toEqual([]);

      await page.clock.resume();
      // llmlint: ignore-end[tests_mirror_real_usage]
      // Pressing it again takes the snapshot the browser now encodes.
      const saving = page.waitForEvent("download");
      await save.click();
      const download = await saving;
      expect(download.suggestedFilename()).toBe("skills-chart.png");
      const bytes = await readFile(await download.path());
      expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
      await expect(
        page.getByText("Snapshot saved as skills-chart.png", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText("The snapshot could not be taken"),
      ).toHaveCount(0);
      expect(downloads).toEqual(["skills-chart.png"]);
    });

    test("opens the styled two-paragraph info tooltip by pointer and keyboard, with no native title", async ({
      page,
    }) => {
      await page.goto(renderPath.url);
      const marker = page.getByRole("button", { name: "About this view" });
      const tooltip = page.getByRole("tooltip");
      await expect(tooltip).toBeHidden();
      await expectNoTitle(marker);

      await marker.hover();
      await expectStyledTooltip(marker, tooltip);
      await page.mouse.move(0, 0);
      await expect(tooltip).toBeHidden();

      // From the keyboard: Tab from the view toggle, then Escape closes it.
      await page.getByRole("button", { name: "View Dropdowns" }).focus();
      await page.keyboard.press("Tab");
      await expect(marker).toBeFocused();
      await expectStyledTooltip(marker, tooltip);
      await page.keyboard.press("Escape");
      await expect(tooltip).toBeHidden();
    });

    for (const view of ["at the top", "zoomed in"])
      test(`reaches every segment and category control by keyboard, each with a visible focus ring, ${view}`, async ({
        page,
      }) => {
        await page.goto(renderPath.url);
        if (view === "zoomed in") {
          await page
            .getByRole("button", { name: "Explore Programming category" })
            .click();
          await expectView(page, ["Programming"]);
        }
        const labels = await viewLabels(page);
        // Tab from the hover toggle, the last of the toolbar, lands on the chart.
        await page
          .getByRole("button", { name: "Show closest data on hover" })
          .focus();
        await page.keyboard.press("Tab");
        const reached: string[] = [];
        for (let step = 0; step < labels.length; step++) {
          const focused = segmentButtons(page).nth(step);
          await expect(focused).toBeFocused();
          reached.push(
            defined(await focused.getAttribute("aria-label"), "segment name"),
          );
          await expect.poll(() => focusRingOn(page, step)).toBe(true);
          await page.keyboard.press("ArrowRight");
        }
        expect(reached).toEqual(labels);
        // The arrows wrap round, and Tab leaves the chart for its controls.
        await expect(segmentButtons(page).first()).toBeFocused();
        await page.keyboard.press("Tab");
        const controls =
          view === "zoomed in"
            ? ["Zoom out from Programming"]
            : live.rows
                .filter((row) => row.length === 1)
                .map((row) => `Explore ${row[0]} category`);
        const drawnOrder = await page
          .getByRole("button", {
            name: /^(Explore .* category|Zoom out from .*)$/,
          })
          .allTextContents();
        expect(drawnOrder.slice().sort()).toEqual(controls.slice().sort());
        for (const name of drawnOrder) {
          const control = page.getByRole("button", { name });
          await expect(control).toBeFocused();
          await expectOutlineRing(control);
          await page.keyboard.press("Tab");
        }
      });

    test("zooms from the keyboard with Enter and back out with Escape", async ({
      page,
    }) => {
      await page.goto(renderPath.url);
      await page
        .getByRole("button", { name: "Show closest data on hover" })
        .focus();
      await page.keyboard.press("Tab");
      await expect(stats(page)).toBeVisible();
      for (let depth = 1; depth <= DEEP_PATH.length; depth++) {
        const labels = await viewLabels(page);
        const index = labels.findIndex(
          (label, at) =>
            (depth === 1 || at > 0) && nameOf(label) === DEEP_PATH[depth - 1],
        );
        for (let step = 0; step < index; step++)
          await page.keyboard.press("ArrowRight");
        await page.keyboard.press("Enter");
        await expectView(page, DEEP_PATH.slice(0, depth));
        await expect(segmentButtons(page).first()).toBeFocused();
      }
      await page.keyboard.press("Escape");
      await expectView(page, DEEP_PATH.slice(0, 2));
      await expect(segmentButtons(page).first()).toBeFocused();
    });
  });

  test.describe(`${renderPath.name} at 375px by touch`, () => {
    test.use({ viewport: phone, hasTouch: true });

    test("zooms in by tapping a segment and out by tapping the centre, three levels deep", async ({
      page,
    }) => {
      await page.goto(renderPath.url);
      await zoomThreeLevels(page, (x, y) => page.touchscreen.tap(x, y));
    });

    test("a tap both zooms into the segment and shows its name, level and hours", async ({
      page,
    }) => {
      await page.goto(renderPath.url);
      const programming = await labelFor(page, "Programming");
      const at = await pointIn(page, programming);
      await page.touchscreen.tap(at.x, at.y);
      await expectView(page, ["Programming"]);
      await expect(stats(page)).toBeVisible();
      await expect(stats(page)).toContainText("Programming");
      await expect(stats(page)).toContainText("High Aptitude, level 5 of 5");
      await expect(stats(page)).toContainText("Est. Hours: 21,724");
      // The facts stay inside the phone's width.
      const box = await stats(page).boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
        phone.width,
      );

      // A tap on a skill with nothing inside it shows its facts too.
      const leaf = defined(
        (await viewLabels(page)).find(
          (label, index) => index > 0 && nameOf(label) === "Python",
        ),
        "Python skill segment",
      );
      const python = await pointIn(page, leaf);
      await page.touchscreen.tap(python.x, python.y);
      await expect(stats(page)).toContainText("Python");
      await expect(stats(page)).toContainText(/Est\. Hours: [\d,]+/);
    });

    test("opens and closes the info tooltip by tap", async ({ page }) => {
      await page.goto(renderPath.url);
      const marker = page.getByRole("button", { name: "About this view" });
      const tooltip = page.getByRole("tooltip");
      await marker.tap();
      await expectStyledTooltip(marker, tooltip);
      await marker.tap();
      await expect(tooltip).toBeHidden();
    });
  });

  for (const viewport of [desktop, phone])
    test.describe(`${renderPath.name} at ${viewport.width}px`, () => {
      test.use({ viewport });

      test("holds axe's rules on the chart at rest, zoomed in and labelled", async ({
        page,
      }) => {
        await page.goto(renderPath.url);
        await expectAxeClean(page);
        await page
          .getByRole("button", { name: "Explore Programming category" })
          .click();
        await expectView(page, ["Programming"]);
        await page
          .getByRole("button", { name: "Zoom out from Programming" })
          .focus();
        await expect(stats(page)).toBeVisible();
        await page.getByRole("button", { name: "About this view" }).focus();
        await expect(page.getByRole("tooltip")).toBeVisible();
        await expectAxeClean(page);
      });
    });
}

async function expectAxeClean(page: Page) {
  expect(await contrastViolations(page)).toEqual([]);
  const { violations } = await new AxeBuilder({ page })
    // llmlint: ignore[e2e_uses_accessible_selectors] AxeBuilder.include takes CSS selectors by design and accepts no role or accessible-name locator; this one names the skills pane, so the host page's other panes are left to their own journeys.
    .include(".skills-pane")
    .analyze();
  expect(
    violations.map(({ id, nodes }) => ({ id, nodes: nodes.length })),
  ).toEqual([]);
}

/**
 * Which segments carry their name as text, and which of those names reach
 * past their own segment's edge: every corner of each name's drawn box must
 * lie inside the shape of the segment it names.
 */
async function labelledSegments(page: Page) {
  // llmlint: ignore[tests_mirror_real_usage] Whether text stays inside a drawn shape is geometry, which no accessible query exposes; this reads the shapes and text boxes the browser actually drew.
  return drawnShapes(page).evaluateAll((paths) => {
    const labelled: string[] = [];
    const overflowing: string[] = [];
    paths.forEach((path) => {
      // A segment's name is written just after its shape.
      const text = path.nextElementSibling;
      if (
        !(path instanceof SVGPathElement) ||
        !(text instanceof SVGTextElement)
      )
        return;
      const name = text.textContent ?? "";
      labelled.push(name);
      const box = text.getBBox();
      const matrix =
        text.transform.baseVal.consolidate()?.matrix ?? new DOMMatrix();
      const corners: [number, number][] = [
        [box.x, box.y],
        [box.x + box.width, box.y],
        [box.x, box.y + box.height],
        [box.x + box.width, box.y + box.height],
      ];
      if (
        corners.some(
          ([x, y]) =>
            !path.isPointInFill(new DOMPoint(x, y).matrixTransform(matrix)),
        )
      )
        overflowing.push(name);
    });
    return { labelled, overflowing };
  });
}

/** The skill segments drawn nearest the chart's top and its bottom. */
async function topAndBottomSegments(page: Page) {
  const labels = await viewLabels(page);
  // llmlint: ignore[tests_mirror_real_usage] Which segment is drawn highest or lowest is geometry no accessible query exposes; the segments are then driven through the pointer by their accessible names.
  const extremes = await drawnShapes(page).evaluateAll((paths) => {
    const boxes = paths.map((path) => {
      const box = path.getBoundingClientRect();
      return { centre: box.top + box.height / 2, height: box.height };
    });
    // Outer-ring skills only, wide enough to point at.
    const indexes = boxes
      .map((box, index) => ({ ...box, index }))
      .filter((box) => box.height > 4);
    const top = indexes.reduce((best, box) =>
      box.centre < best.centre ? box : best,
    );
    const bottom = indexes.reduce((best, box) =>
      box.centre > best.centre ? box : best,
    );
    return [top.index, bottom.index];
  });
  return extremes.map((index) => defined(labels[index], `segment ${index}`));
}

/**
 * How far the hover label sits from the segment it names, the two colours,
 * and where the label is.
 */
async function besideCheck(page: Page, label: string) {
  const index = (await viewLabels(page)).indexOf(label);
  // llmlint: ignore[tests_mirror_real_usage] Whether the label sits beside its segment is geometry; this reads the box and fill the browser drew for that segment.
  const segment = await drawnShapes(page)
    .nth(index)
    .evaluate((path) => {
      const box = path.getBoundingClientRect();
      return {
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
        colour: getComputedStyle(path).fill,
      };
    });
  const shown = await stats(page).evaluate((element) => {
    const box = element.getBoundingClientRect();
    return {
      left: box.left,
      right: box.right,
      top: box.top,
      bottom: box.bottom,
      colour: getComputedStyle(element).backgroundColor,
    };
  });
  const dx = Math.max(
    0,
    segment.left - shown.right,
    shown.left - segment.right,
  );
  const dy = Math.max(
    0,
    segment.top - shown.bottom,
    shown.top - segment.bottom,
  );
  return {
    gap: Math.hypot(dx, dy),
    labelColour: shown.colour,
    segmentColour: segment.colour,
    position: { x: shown.left, y: shown.top },
  };
}

/**
 * The shapes the chart's first segment is drawn as, one per frame the browser
 * paints, from before a zoom starts until well after it lands.
 */
async function framesOfZoom(page: Page, start: () => Promise<void>) {
  await chart(page).scrollIntoViewIfNeeded();
  // llmlint: ignore[e2e_uses_accessible_selectors,tests_mirror_real_usage] An animation is a change of drawn shape from frame to frame, which no accessible query can observe; this records the first segment's shape on every painted frame.
  await chart(page).evaluate((svg) => {
    const frames: string[] = [];
    const began = performance.now();
    const record = () => {
      // The first segment is re-read each frame, since a zoom replaces it: its
      // shape is the first child of the chart's first child.
      frames.push(
        svg.firstElementChild?.firstElementChild?.getAttribute("d") ?? "",
      );
      if (performance.now() - began < 1500) requestAnimationFrame(record);
      else svg.setAttribute("data-frames", JSON.stringify(frames));
    };
    requestAnimationFrame(record);
  });
  await start();
  await expect(chart(page)).toHaveAttribute("data-frames", /.+/, {
    timeout: 5000,
  });
  const frames = z
    .array(z.string())
    .parse(
      JSON.parse(
        defined(await chart(page).getAttribute("data-frames"), "frame record"),
      ),
    );
  const before = defined(frames[0], "frame before the zoom");
  const after = defined(frames.at(-1), "frame after the zoom");
  return {
    before,
    after,
    // Shapes drawn part of the way between the two views.
    between: frames.filter((frame) => frame !== before && frame !== after),
  };
}

/** Whether the chart draws its focus ring around the `index`th segment. */
async function focusRingOn(page: Page, index: number) {
  // llmlint: ignore[e2e_uses_accessible_selectors] The focus ring is a drawn outline inside the one chart image, with no role or accessible name; the focused button already carries the segment's name, and this checks the outline drawn for it.
  const ring = chart(page).locator(".segment-focus-ring");
  if ((await ring.count()) !== 1) return false;
  // The same shape, to the precision it is drawn at: the prerendered page and
  // the browser can differ in a coordinate's last digits.
  const numbers = (shape: string | null) =>
    (shape ?? "").match(/-?\d+(\.\d+)?/g) ?? [];
  const ringNumbers = numbers(await ring.getAttribute("d"));
  const segmentNumbers = numbers(
    await drawnShapes(page).nth(index).getAttribute("d"),
  );
  const stroke = await ring.evaluate((element) => {
    const style = getComputedStyle(element);
    return { width: Number.parseFloat(style.strokeWidth), paint: style.stroke };
  });
  return (
    ringNumbers.length > 0 &&
    ringNumbers.length === segmentNumbers.length &&
    ringNumbers.every(
      (value, at) =>
        Math.abs(Number(value) - Number(segmentNumbers[at])) < 1e-6,
    ) &&
    stroke.width >= 2 &&
    stroke.paint !== "none"
  );
}

/** A solid outline at least 2px wide around a focused control. */
async function expectOutlineRing(control: Locator) {
  const ring = await control.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      style: style.outlineStyle,
      width: Number.parseFloat(style.outlineWidth),
    };
  });
  expect(ring.style).toBe("solid");
  expect(ring.width).toBeGreaterThanOrEqual(2);
}

async function expectNoTitle(marker: Locator) {
  expect(
    await marker.evaluate((element) => {
      const titled: string[] = [];
      for (let node: Element | null = element; node; node = node.parentElement)
        if (node.hasAttribute("title")) titled.push(node.tagName);
      // llmlint: ignore[e2e_uses_accessible_selectors] A native title is an attribute or an SVG <title>, which no role or accessible-name query can find; this checks the marker carries neither inside it.
      element.querySelectorAll("[title], title").forEach((node) => {
        titled.push(node.tagName);
      });
      return titled;
    }),
  ).toEqual([]);
}

/**
 * The tooltip shows its two paragraphs on its own dark, rounded panel above
 * the marker, and describes the marker.
 */
async function expectStyledTooltip(marker: Locator, tooltip: Locator) {
  await expect(tooltip).toBeVisible();
  await expect(tooltip.getByRole("paragraph")).toHaveCount(2);
  await expect(tooltip.getByRole("paragraph").last()).toHaveText(
    "For more information, such as relevant project experience, please contact me.",
  );
  await expect(marker).toHaveAccessibleDescription(/please contact me\.$/);
  const look = await tooltip.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      background: style.backgroundColor,
      radius: Number.parseFloat(style.borderTopLeftRadius),
    };
  });
  expect(look.background).toBe("rgb(61, 63, 66)");
  expect(look.radius).toBeGreaterThan(0);
  const tip = await tooltip.boundingBox();
  const mark = await marker.boundingBox();
  expect((tip?.y ?? 0) + (tip?.height ?? 0)).toBeLessThanOrEqual(mark?.y ?? 0);
}
