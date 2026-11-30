import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  groupTimelineEntries,
  type TimelineEntry,
  timeline,
  timelineLabel,
} from "@site/data-access-timeline";
import { contrastViolations } from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design, as CLAUDE.md's Journeys section records: `timeline:e2e` depends on
// the production prerender, and scripts/serve/serve-e2e.mjs serves those built
// bytes, so every journey here drives the bundle a visitor receives rather than
// a dev server. Splitting them into a separate e2e project would restructure
// the whole workspace.

const renderPaths: readonly { readonly name: string; readonly url: string }[] =
  [
    { name: "host-composed", url: "" },
    { name: "standalone remote", url: "remotes/timeline/" },
  ];

const viewports = [
  { name: "desktop", width: 1280, height: 800, phone: false },
  { name: "phone", width: 375, height: 812, phone: true },
] as const;

/**
 * The narrower desktop the visual captures are taken at, where a long title on
 * a short bar fits neither inside nor beside it.
 */
const captureDesktop = {
  name: "narrow desktop",
  width: 1110,
  height: 900,
  phone: false,
} as const;

function entryFor(id: string): TimelineEntry {
  const entry = timeline.find((candidate) => candidate.id === id);
  if (!entry) throw new Error(`The CV no longer records the ${id} entry`);
  return entry;
}

/** Every bar, in the order the chart draws them: rows newest first. */
const drawnOrder = groupTimelineEntries(timeline).flatMap(([, group]) => group);

/** A bar's accessible name: its role, organisation and both dates. */
function barName(entry: TimelineEntry) {
  return `${timelineLabel(entry)} at ${entry.organization}, ${entry.start} to ${entry.end ?? "present"}`;
}

/** "Apr 2021", read by the browser's own calendar rather than the app's. */
function month(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function liveDates(entry: TimelineEntry) {
  return `${month(entry.start)} - ${entry.end ? month(entry.end) : "Present"}`;
}

/**
 * A bar, by the record its name carries. A bar showing its role abbreviated
 * begins its name with that abbreviation, so the record ends the name.
 */
function bar(page: Page, entry: TimelineEntry) {
  return page.getByRole("button", {
    name: new RegExp(
      `(^|: )${barName(entry).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    ),
  });
}

function details(page: Page) {
  return page.getByRole("region", { name: "Position details" });
}

/** The polite region each selection is announced through. */
function announcer(page: Page) {
  // llmlint: ignore[e2e_uses_accessible_selectors] A polite live region has no role and no name: it is found by the attribute that makes assistive technology announce it.
  return page
    .getByRole("region", { name: "Timeline visualization" })
    .locator('[aria-live="polite"]');
}

/**
 * The panel names the selected spell's organisation, role and live-format
 * dates, lists every description line the CV records for it, and sits below
 * the chart inside the card.
 */
async function expectDetailsOf(page: Page, entry: TimelineEntry) {
  const panel = details(page);
  await expect(panel.getByRole("heading", { level: 3 })).toHaveText(
    entry.organization,
  );
  await expect(panel).toContainText(timelineLabel(entry));
  await expect(panel).toContainText(liveDates(entry));
  const highlights = "highlights" in entry ? (entry.highlights ?? []) : [];
  if (highlights.length > 0)
    await expect(panel.getByRole("listitem")).toHaveText(highlights);
  else await expect(panel.getByRole("listitem")).toHaveCount(0);
  const [panelBox, chartBox, cardBox] = await Promise.all([
    panel.boundingBox(),
    page
      .getByRole("region", { name: "Education and employment by year" })
      .boundingBox(),
    page.getByRole("region", { name: "Timeline visualization" }).boundingBox(),
  ]);
  if (!panelBox || !chartBox || !cardBox) throw new Error("nothing laid out");
  expect(panelBox.y).toBeGreaterThanOrEqual(chartBox.y + chartBox.height);
  expect(panelBox.x).toBeGreaterThanOrEqual(cardBox.x);
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(
    cardBox.x + cardBox.width,
  );
  expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(
    cardBox.y + cardBox.height,
  );
  await expect(announcer(page)).toHaveText(
    `Showing ${timelineLabel(entry)} at ${entry.organization}`,
  );
}

async function openTimeline(page: Page, url: string) {
  await page.goto(url);
  await expect(
    page.getByRole("region", { name: "Education and employment by year" }),
  ).toBeVisible();
  await expect(details(page)).toHaveCount(0);
}

const senior = entryFor("carbon_health_senior");

for (const renderPath of renderPaths)
  for (const viewport of viewports) {
    test.describe(`${renderPath.name} at ${viewport.width}px`, () => {
      test.use({
        viewport: { width: viewport.width, height: viewport.height },
      });

      test("a hovered bar opens its details, which stay once the pointer leaves", async ({
        page,
      }) => {
        await openTimeline(page, renderPath.url);
        await bar(page, senior).hover();
        await expectDetailsOf(page, senior);

        await page.mouse.move(0, 0);
        await expectDetailsOf(page, senior);
        await expect(bar(page, senior)).toHaveAttribute("aria-current", "true");
      });

      test("a bar reached by Tab opens its details, which stay once focus leaves", async ({
        page,
      }) => {
        await openTimeline(page, renderPath.url);
        await page.getByRole("checkbox", { name: "Education" }).focus();
        const at = drawnOrder.indexOf(senior);
        for (let step = 0; step <= at; step += 1)
          await page.keyboard.press("Tab");
        await expect(bar(page, senior)).toBeFocused();
        await expectDetailsOf(page, senior);

        // Clicking the pane's heading, which takes no focus, leaves the chart.
        await page
          .getByRole("heading", { name: "Educated and Experienced" })
          .click();
        await expect(bar(page, senior)).not.toBeFocused();
        await expectDetailsOf(page, senior);
      });

      test("every bar is reached by Tab in row order, opens its details on focus, and shows its focus", async ({
        page,
      }) => {
        await openTimeline(page, renderPath.url);
        await page.getByRole("checkbox", { name: "Education" }).focus();
        for (const entry of drawnOrder) {
          await page.keyboard.press("Tab");
          const focused = bar(page, entry);
          await expect(focused).toBeFocused();
          await expect(details(page)).toContainText(timelineLabel(entry));
          await expect(announcer(page)).toHaveText(
            `Showing ${timelineLabel(entry)} at ${entry.organization}`,
          );
          // llmlint: ignore[tests_mirror_real_usage] A focus ring is paint: only the focused bar's computed outline says whether a keyboard user can see where they are.
          const ring = await focused.evaluate((element) => {
            const style = getComputedStyle(element);
            return { style: style.outlineStyle, width: style.outlineWidth };
          });
          expect(ring.style).toBe("solid");
          expect(Number.parseFloat(ring.width)).toBeGreaterThanOrEqual(2);
        }
      });

      for (const key of ["Enter", "Space"])
        test(`${key} on a focused bar selects it again after the pointer chose another`, async ({
          page,
        }) => {
          await openTimeline(page, renderPath.url);
          await bar(page, senior).focus();
          await expectDetailsOf(page, senior);
          const other = entryFor("parliament_tutor");
          await bar(page, other).hover();
          await expectDetailsOf(page, other);

          await page.keyboard.press(key);
          await expectDetailsOf(page, senior);
        });

      test("names every bar by role, organisation and dates, with no native tooltip", async ({
        page,
      }) => {
        await openTimeline(page, renderPath.url);
        for (const entry of drawnOrder) {
          await expect(bar(page, entry)).toBeVisible();
          await expect(bar(page, entry)).not.toHaveAttribute("title");
        }
        await expect(
          page
            .getByRole("region", { name: "Education and employment by year" })
            .getByRole("button"),
        ).toHaveCount(drawnOrder.length);
      });

      test("holds axe's rules with the details open", async ({ page }) => {
        await openTimeline(page, renderPath.url);
        await bar(page, senior).hover();
        await expectDetailsOf(page, senior);
        expect(await contrastViolations(page)).toEqual([]);
        // llmlint: ignore[e2e_uses_accessible_selectors] axe scopes a scan by CSS selector only; this one names the timeline pane, so the host page's other panes are left to their own journeys.
        const { violations, passes } = await new AxeBuilder({ page })
          .include(".timeline-pane")
          .analyze();
        expect(
          violations.map(({ id, nodes }) => ({ id, nodes: nodes.length })),
        ).toEqual([]);
        // The label-in-name rule (WCAG 2.5.3) ran un-suppressed and passed on
        // every bar, rather than holding only because it never applied.
        expect(
          passes.find(({ id }) => id === "label-content-name-mismatch")?.nodes
            .length,
        ).toBe(drawnOrder.length);
      });
    });

    test.describe(`${renderPath.name} by touch at ${viewport.width}px`, () => {
      test.use({
        viewport: { width: viewport.width, height: viewport.height },
        hasTouch: true,
      });

      test("a tapped bar opens its details", async ({ page }) => {
        await openTimeline(page, renderPath.url);
        await bar(page, senior).tap();
        await expectDetailsOf(page, senior);
        await expect(bar(page, senior)).toHaveAttribute("aria-current", "true");
      });
    });
  }

type Rect = { left: number; right: number; top: number; bottom: number };

interface LabelLayout {
  name: string;
  bar: Rect;
  row: Rect;
  padding: number;
  shown: { which: "full" | "short"; text: string; box: Rect; clipped: boolean };
  widths: { full: number; short: number };
  texts: { full: string; short: string };
}

/**
 * What a visitor sees of one bar's label: which of its two titles shows, and
 * where it is drawn against the bar and the row, beside how wide each title
 * sets unclipped.
 */
async function labelLayout(period: Locator): Promise<LabelLayout> {
  // llmlint: ignore-block[tests_mirror_real_usage, e2e_uses_accessible_selectors] The bar is found by its accessible name. Where its label lands is layout: only the bar's own box, its row's box, and the boxes and painted visibility of the two titles it writes say whether a label sits inside, beside, or is cut short. The titles and the row have no role of their own; they are reached from the bar the locator found.
  return period.evaluate((element) => {
    const rect = (target: Element): Rect => {
      const box = target.getBoundingClientRect();
      return {
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
      };
    };
    const labels = [...element.querySelectorAll<HTMLElement>("[data-label]")];
    const shown = labels.find(
      (label) => getComputedStyle(label).visibility === "visible",
    );
    if (!shown) throw new Error("the bar shows no label");
    const style = getComputedStyle(element);
    const title = (which: string) =>
      labels.find((label) => label.dataset.label === which) as HTMLElement;
    return {
      name: element.getAttribute("aria-label") ?? "",
      bar: rect(element),
      row: rect(element.parentElement as HTMLElement),
      padding:
        Number.parseFloat(style.paddingLeft) +
        Number.parseFloat(style.paddingRight),
      shown: {
        which: shown.dataset.label as "full" | "short",
        text: shown.textContent ?? "",
        box: rect(shown),
        clipped:
          shown.scrollWidth > shown.clientWidth + 1 ||
          getComputedStyle(shown).textOverflow === "ellipsis",
      },
      widths: {
        full: title("full").getBoundingClientRect().width,
        short: title("short").getBoundingClientRect().width,
      },
      texts: {
        full: title("full").textContent ?? "",
        short: title("short").textContent ?? "",
      },
    };
  });
  // llmlint: ignore-end[tests_mirror_real_usage, e2e_uses_accessible_selectors]
}

/** The gap timeline.css sets between a bar and a label beside it. */
const GAP = 6;
// Sub-pixel rounding between a box and the boxes it is compared with.
const SLACK = 0.5;

type Placement = `${"full" | "short"} ${"inside" | "right" | "left"}`;

function fits(layout: LabelLayout, placement: Placement): boolean {
  const [which, side] = placement.split(" ") as ["full" | "short", string];
  const width = layout.widths[which];
  if (side === "inside")
    return width + layout.padding <= layout.bar.right - layout.bar.left + SLACK;
  if (side === "right")
    return layout.bar.right + GAP + width <= layout.row.right + SLACK;
  return layout.bar.left - GAP - width >= layout.row.left - SLACK;
}

function placementOf(layout: LabelLayout): Placement {
  const { box, which } = layout.shown;
  if (box.left >= layout.bar.right - SLACK) return `${which} right`;
  if (box.right <= layout.bar.left + SLACK) return `${which} left`;
  return `${which} inside`;
}

function overlaps(a: Rect, b: Rect) {
  return (
    a.left < b.right - SLACK &&
    b.left < a.right - SLACK &&
    a.top < b.bottom - SLACK &&
    b.top < a.bottom - SLACK
  );
}

for (const renderPath of renderPaths)
  for (const viewport of [...viewports, captureDesktop])
    test(`${renderPath.name} places each label inside, then beside, then abbreviated, at ${viewport.width}px`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await openTimeline(page, renderPath.url);
      await page.evaluate(() => document.fonts.ready);
      const chart = page.getByRole("region", {
        name: "Education and employment by year",
      });
      const order: Placement[] = [
        "full inside",
        "full right",
        "full left",
        "short inside",
        "short right",
        "short left",
      ];
      // The labels are placed once the chart has measured them, so read until
      // every one has settled where the priority puts it.
      const firstFit = (layout: LabelLayout) =>
        order.find((placement) => fits(layout, placement));
      let layouts: LabelLayout[] = [];
      await expect
        .poll(async () => {
          layouts = await Promise.all(
            drawnOrder.map((entry) => labelLayout(bar(page, entry))),
          );
          return layouts
            .filter((layout) => placementOf(layout) !== firstFit(layout))
            .map(
              (layout) =>
                `${layout.name}: ${placementOf(layout)}, first fit ${firstFit(layout) ?? "none"}`,
            );
        })
        .toEqual([]);
      const chartBox = await chart.boundingBox();
      if (!chartBox) throw new Error("the chart is not laid out");
      const placements = layouts.map(placementOf);
      for (const [at, layout] of layouts.entries()) {
        const placement = placements[at] as Placement;
        expect(order, layout.name).toContain(placement);
        expect(firstFit(layout), layout.name).toBe(placement);
        expect(layout.shown.text, layout.name).toBe(
          layout.texts[layout.shown.which],
        );
        expect(layout.shown.clipped, layout.name).toBe(false);
        // A speech-input user names the bar by the label it shows, so its name
        // contains that label as well as the whole record (WCAG 2.5.3).
        expect(layout.name).toContain(layout.shown.text);
        expect(
          layout.name.endsWith(barName(drawnOrder[at] as TimelineEntry)),
        ).toBe(true);
        const { box } = layout.shown;
        if (placement.endsWith("inside")) {
          expect(box.left, layout.name).toBeGreaterThanOrEqual(
            layout.bar.left - SLACK,
          );
          expect(box.right, layout.name).toBeLessThanOrEqual(
            layout.bar.right + SLACK,
          );
        }
        expect(box.left, layout.name).toBeGreaterThanOrEqual(
          layout.row.left - SLACK,
        );
        expect(box.right, layout.name).toBeLessThanOrEqual(
          layout.row.right + SLACK,
        );
        expect(box.right, layout.name).toBeLessThanOrEqual(
          chartBox.x + chartBox.width + SLACK,
        );
        // A label set beside its bar crosses no other bar and no other label.
        for (const [other, neighbour] of layouts.entries())
          if (other !== at) {
            expect(
              overlaps(box, neighbour.bar),
              `${layout.name} over ${neighbour.name}`,
            ).toBe(false);
            expect(
              overlaps(box, neighbour.shown.box),
              `${layout.name} over ${neighbour.name}'s label`,
            ).toBe(false);
          }
      }
      expect(
        placements.filter((placement) => placement.endsWith("inside")).length,
      ).toBeGreaterThan(0);
      expect(
        placements.filter((placement) => !placement.endsWith("inside")).length,
      ).toBeGreaterThan(0);
      const abbreviated = placements.filter((placement) =>
        placement.startsWith("short"),
      );
      // At 1280px every full title fits somewhere and at 375px some cannot; at
      // the narrower desktop the visual captures use, whichever must be
      // abbreviated rather than clipped is checked by the priority above.
      if (viewport.phone) expect(abbreviated.length).toBeGreaterThan(0);
      else if (viewport.width === 1280) expect(abbreviated).toEqual([]);
    });
