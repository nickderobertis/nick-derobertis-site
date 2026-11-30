import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  contrastRatio,
  expectIcon,
  expectIconsAudited,
  heldDataJourneys,
  parseCssColor,
  white,
} from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design, as CLAUDE.md's Journeys section records: `timeline:e2e` depends on
// the production prerender, and scripts/serve/serve-e2e.mjs serves those built
// bytes, so every journey here drives the bundle a visitor receives rather than
// a dev server. Splitting them into a separate e2e project would restructure
// the whole workspace.

// llmlint: ignore[e2e_not_mocked] Holding the pane's data unresolved is the journey's subject, because only then does a browser see the pane's skeleton: the helper delays the server's own response and changes no byte of it, so the real boundary still runs.
heldDataJourneys("timeline", {
  url: "**/remotes/timeline/**",
  marker: "Parliament Tutors",
  content: (page) => page.getByLabel("Education and employment by year"),
});

// Each organisation the chart rows name, in full on a desktop and in the
// short form a phone shows.
const organizations: ReadonlyArray<readonly [full: string, short: string]> = [
  ["University of Florida", "UF"],
  ["Virginia Commonwealth University", "VCU"],
  ["Spendoso, LLC", "Spendoso"],
  ["Stealth Mode Startup", "Stealth"],
  ["Carbon Health Technologies", "CH"],
  ["Claimfound, Inc.", "CF"],
  ["Parliament Tutors", "PT"],
  ["CNC Partners", "CNC"],
  ["Eastern Virginia Bankshares", "EVB"],
  ["Federal Reserve Board of Governors", "FRBG"],
];

const renderPaths: readonly { readonly name: string; readonly url: string }[] =
  [
    { name: "host-composed", url: "" },
    { name: "standalone remote", url: "remotes/timeline/" },
  ];

const timelineRows = [
  "Ph.D. in Business Administration - Finance and Real Estate at University of Florida, 2014-08-15 to 2021-05-15",
  "Master of Science in Business, Concentration in Finance at Virginia Commonwealth University, 2013-08-15 to 2014-05-15",
  "Bachelor of Science in Business, Concentration in Finance at Virginia Commonwealth University, 2010-08-15 to 2013-05-15",
  "Co-Founder and Chief Technology Officer at Spendoso, LLC, 2022-08-01 to present",
  "Lead Product Manager and Engineer at Stealth Mode Startup, 2022-11-25 to present",
  "Staff Software Engineer at Carbon Health Technologies, 2022-09-01 to present",
  "Co-Founder and Chief Technology Officer at Claimfound, Inc., 2016-08-15 to 2022-12-31",
  "Senior Software Engineer at Carbon Health Technologies, 2021-04-12 to 2022-08-31",
  "Tutor at Parliament Tutors, 2017-09-01 to 2021-04-12",
  "Managing Partner at CNC Partners, 2013-05-15 to 2014-08-15",
  "Portfolio Analyst, Portfolio Management at Eastern Virginia Bankshares, 2012-08-15 to 2013-08-15",
  "Credit Risk Intern, Banking Supervision & Regulation at Federal Reserve Board of Governors, 2011-05-15 to 2011-08-15",
  "Graduate Assistant at University of Florida, 2014-08-15 to 2021-05-31",
  "Graduate Assistant at Virginia Commonwealth University, 2013-09-01 to 2014-08-15",
] satisfies readonly [string, ...string[]];

const timelineColors: readonly (readonly [string, string])[] = [
  [timelineRows[0], "rgb(177, 58, 69)"],
  [timelineRows[1], "rgb(169, 0, 38)"],
  [timelineRows[2], "rgb(169, 79, 200)"],
  [timelineRows[3], "rgb(127, 17, 12)"],
  [timelineRows[4], "rgb(40, 52, 74)"],
  [timelineRows[5], "rgb(187, 165, 237)"],
  [timelineRows[6], "rgb(139, 16, 16)"],
  [timelineRows[7], "rgb(172, 116, 16)"],
  [timelineRows[8], "rgb(192, 85, 169)"],
  [timelineRows[9], "rgb(239, 62, 102)"],
  [timelineRows[10], "rgb(22, 60, 138)"],
  [timelineRows[11], "rgb(255, 183, 227)"],
  [timelineRows[12], "rgb(221, 52, 52)"],
  [timelineRows[13], "rgb(221, 52, 52)"],
];

/**
 * A screenshot's pixels as RGB triples, decoded by the page's own browser:
 * the workspace keeps image codecs out of every app's sources.
 */
async function screenshotRgb(page: Page, png: Buffer) {
  const { width, height, raw } = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const bitmap = await createImageBitmap(
      new Blob([bytes], { type: "image/png" }),
      { colorSpaceConversion: "none", premultiplyAlpha: "none" },
    );
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no 2d context to decode the screenshot");
    context.drawImage(bitmap, 0, 0);
    const rgba = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    let binary = "";
    for (let at = 0; at < rgba.length; at += 4)
      binary += String.fromCharCode(
        rgba[at] ?? 0,
        rgba[at + 1] ?? 0,
        rgba[at + 2] ?? 0,
      );
    return { width: bitmap.width, height: bitmap.height, raw: btoa(binary) };
  }, png.toString("base64"));
  return {
    data: Buffer.from(raw, "base64"),
    info: { width, height, channels: 3 },
  };
}

/**
 * What the chart paints to the left of a name, across the name's own height,
 * as the visitor sees it. A background, a rule or a border is the same colour
 * all the way down a pixel column; a glyph is not. Each column that changes
 * colour top to bottom comes back as its x offset from the chart's edge.
 */
async function strayMarksBeside(page: Page, chart: Locator, label: Locator) {
  const image = await chart.screenshot({ animations: "disabled" });
  const [chartBox, labelBox] = await Promise.all([
    chart.boundingBox(),
    label.boundingBox(),
  ]);
  expect(chartBox).not.toBeNull();
  expect(labelBox).not.toBeNull();
  if (!chartBox || !labelBox) return [];
  const scale = await page.evaluate(() => window.devicePixelRatio);
  const { data, info } = await screenshotRgb(page, image);
  const left = Math.floor((labelBox.x - chartBox.x) * scale) - 1;
  const top = Math.ceil((labelBox.y - chartBox.y) * scale);
  const bottom = Math.floor(
    (labelBox.y + labelBox.height - chartBox.y) * scale,
  );
  expect(
    left,
    "the name sits inside the chart, clear of its edge",
  ).toBeGreaterThan(0);
  const pixel = (x: number, y: number) => {
    const at = (y * info.width + x) * info.channels;
    return `${data[at]},${data[at + 1]},${data[at + 2]}`;
  };
  const marked: number[] = [];
  for (let x = 0; x < left; x += 1)
    for (let y = top + 1; y < bottom; y += 1)
      if (pixel(x, y) !== pixel(x, top)) {
        marked.push(x);
        break;
      }
  return marked;
}

async function openTimeline(page: Page, url: string, state?: string) {
  await page.goto(state ? `${url}?timeline-state=${state}` : url);
}

for (const renderPath of renderPaths) {
  test(`${renderPath.name} renders the complete timeline from CV data`, async ({
    page,
  }) => {
    await openTimeline(page, renderPath.url);
    await expect(
      page.getByRole("heading", { name: "Educated and Experienced" }),
    ).toBeVisible();
    await expect(
      page.getByLabel("Education and employment by year"),
    ).toBeVisible();
    for (const row of timelineRows)
      await expect(page.getByLabel(row, { exact: true })).toBeAttached();
    // Counted inside the chart: composed on Home, the page also carries other
    // panes, whose own labels may say "at" without being timeline entries.
    await expect(
      page
        .getByRole("region", { name: "Education and employment by year" })
        .getByLabel(/ at /),
    ).toHaveCount(timelineRows.length);
    // Each bar is its CV colour, darkened only as far as its white label
    // needs to reach AA: same hue, and unchanged where it already does.
    for (const [row, cvColor] of timelineColors) {
      const bar = page.getByLabel(row, { exact: true });
      // llmlint: ignore[tests_mirror_real_usage] A bar's fill and label colour are computed styles; the bar is found by its accessible name.
      const painted = await bar.evaluate((element) => {
        const style = getComputedStyle(element);
        return { fill: style.backgroundColor, label: style.color };
      });
      const fill = parseCssColor(painted.fill);
      const cv = parseCssColor(cvColor);
      expect(parseCssColor(painted.label)).toEqual(white);
      expect(contrastRatio(white, fill)).toBeGreaterThanOrEqual(4.5);
      if (contrastRatio(white, cv) >= 4.5) expect(fill).toEqual(cv);
      else {
        const scales = [0, 1, 2]
          .filter((channel) => (cv[channel] ?? 0) > 0)
          .map((channel) => (fill[channel] ?? 0) / (cv[channel] ?? 1));
        for (const scale of scales) {
          expect(scale).toBeLessThan(1);
          expect(Math.abs(scale - (scales[0] ?? 0))).toBeLessThan(0.05);
        }
      }
    }
  });

  test(`${renderPath.name} shows the live site's heading and invitation`, async ({
    page,
  }) => {
    await openTimeline(page, renderPath.url);
    const pane = page.getByRole("region", { name: "Educated and Experienced" });
    await expect(
      pane.getByRole("heading", { level: 2, name: "Educated and Experienced" }),
    ).toBeVisible();
    await expect(
      pane.getByText("Hover over positions in the timeline to learn more.", {
        exact: true,
      }),
    ).toBeVisible();
    // Hovering a position opens its details below the chart, which supersede
    // the browser's native tooltip; details.spec.ts drives the panel itself.
    const position = page.getByLabel(timelineRows[3], { exact: true });
    await expect(position).not.toHaveAttribute("title");
    await position.hover();
    await expect(
      page.getByRole("region", { name: "Timeline entry details" }),
    ).toContainText("Spendoso, LLC");
  });

  test(`${renderPath.name} filter legend reads only its labels`, async ({
    page,
  }) => {
    await openTimeline(page, renderPath.url);
    const filters = page.getByRole("group", { name: "Filters:" });
    await expect(filters).toHaveText(
      /^\s*Filters:\s*Employment\s*Education\s*$/,
    );
    // llmlint: ignore-block[tests_mirror_real_usage, e2e_uses_accessible_selectors] The legend is located by its accessible name. A stray glyph drawn by CSS generated content is in no text node and on no element with a role, so the sweep has to visit every element inside the legend and read its ::before and ::after content, which no accessible locator expresses.
    const generated = await filters.evaluate((fieldset) =>
      [...fieldset.querySelectorAll("*")].flatMap((element) =>
        ["::before", "::after"]
          .map((pseudo) => getComputedStyle(element, pseudo).content)
          .filter((content) => content !== "none" && content !== "normal"),
      ),
    );
    // llmlint: ignore-end[tests_mirror_real_usage, e2e_uses_accessible_selectors]
    expect(generated).toEqual([]);
  });

  for (const viewport of [
    { width: 1280, height: 800, short: false },
    { width: 375, height: 812, short: true },
  ])
    test(`${renderPath.name} clips no organisation and sets no icon beside it at ${viewport.width}px`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await openTimeline(page, renderPath.url);
      const chart = page.getByRole("region", {
        name: "Education and employment by year",
      });
      for (const [full, short] of organizations) {
        const name = viewport.short ? short : full;
        const label = chart
          .getByText(name, { exact: true })
          .filter({ visible: true });
        await expect(label).toHaveCount(1);
        expect(
          await strayMarksBeside(page, chart, label),
          `${name} has nothing drawn beside it`,
        ).toEqual([]);
        // llmlint: ignore[tests_mirror_real_usage] The label is located by its text. Clipping is layout: only the label's scroll and client widths, its text-overflow and the label column's box show whether a name is cut short or shares its column.
        const fit = await label.evaluate((element) => {
          const own = element.getBoundingClientRect();
          // llmlint: ignore[e2e_uses_accessible_selectors] The label column is the name's own parent, with no role or name of its own; it is reached from the element the locator found.
          const column = element.parentElement as HTMLElement;
          const style = getComputedStyle(column);
          const box = column.getBoundingClientRect();
          return {
            scrollWidth: element.scrollWidth,
            clientWidth: element.clientWidth,
            overflow: getComputedStyle(element).textOverflow,
            // The name fills the column inside its padding: no slot beside it.
            spare:
              box.width -
              Number.parseFloat(style.paddingLeft) -
              Number.parseFloat(style.paddingRight) -
              Number.parseFloat(style.borderRightWidth) -
              own.width,
          };
        });
        expect(fit.scrollWidth, name).toBeLessThanOrEqual(fit.clientWidth);
        expect(fit.overflow).not.toBe("ellipsis");
        expect(Math.abs(fit.spare), name).toBeLessThan(1);
      }
    });

  test(`${renderPath.name} orders its rows by start date, newest first`, async ({
    page,
  }) => {
    await openTimeline(page, renderPath.url);
    const chart = page.getByRole("region", {
      name: "Education and employment by year",
    });
    // The live site's order, newest start first; the grouping's unit test
    // pins this same order, so the page and the data layer agree.
    const expected = [
      "Stealth Mode Startup",
      "Carbon Health Technologies",
      "Spendoso, LLC",
      "Parliament Tutors",
      "Claimfound, Inc.",
      "University of Florida",
      "Virginia Commonwealth University",
      "CNC Partners",
      "Eastern Virginia Bankshares",
      "Federal Reserve Board of Governors",
    ];
    const tops: number[] = [];
    for (const organization of expected) {
      const label = chart
        .getByText(organization, { exact: true })
        .filter({ visible: true });
      await expect(label).toHaveCount(1);
      tops.push((await label.boundingBox())?.y ?? Number.NaN);
    }
    expect(tops.every((top, at) => at === 0 || top > (tops[at - 1] ?? 0))).toBe(
      true,
    );
  });

  test(`${renderPath.name} filters education`, async ({ page }) => {
    await openTimeline(page, renderPath.url);
    await page.getByRole("checkbox", { name: "Employment" }).uncheck();
    await expect(
      page.getByLabel(/Ph.D. in Business Administration/),
    ).toBeVisible();
    await expect(page.getByLabel(/Staff Software Engineer/)).toHaveCount(0);
    await expect(page.getByLabel(/Graduate Assistant/)).toHaveCount(0);
  });

  test(`${renderPath.name} filters professional and academic employment`, async ({
    page,
  }) => {
    await openTimeline(page, renderPath.url);
    await page.getByRole("checkbox", { name: "Education" }).uncheck();
    await expect(page.getByLabel(/Staff Software Engineer/)).toBeVisible();
    await expect(
      page.getByLabel(/Graduate Assistant at University of Florida/),
    ).toBeVisible();
    await expect(
      page.getByLabel(/Ph.D. in Business Administration/),
    ).toHaveCount(0);
  });

  test(`${renderPath.name} reports no matching filter results`, async ({
    page,
  }) => {
    await openTimeline(page, renderPath.url);
    await page.getByRole("checkbox", { name: "Employment" }).uncheck();
    await page.getByRole("checkbox", { name: "Education" }).uncheck();
    await expect(page.getByRole("status")).toHaveText(
      "No timeline entries match the selected filters.",
    );
  });

  for (const state of ["empty", "loading", "error"]) {
    test(`${renderPath.name} presents its ${state} state`, async ({ page }) => {
      await openTimeline(page, renderPath.url, state);
      if (state === "loading") {
        await expect(
          page.getByRole("status", { name: "Loading timeline", exact: true }),
        ).toBeVisible();
        return;
      }
      const expected =
        state === "empty"
          ? "No education or employment entries are available."
          : "Timeline unavailable";
      const role = state === "error" ? "alert" : "status";
      await expect(
        page.getByRole(role).filter({ hasText: expected }),
      ).toBeVisible();
    });
  }

  test(`${renderPath.name} rejects an invalid timeline state`, async ({
    page,
  }) => {
    await openTimeline(page, renderPath.url, "not-a-timeline-state");
    await expect(
      page.getByLabel("Education and employment by year"),
    ).toBeVisible();
  });

  test(`${renderPath.name} uses compact labels at a mobile viewport`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openTimeline(page, renderPath.url);
    await expect(page.getByText("UF", { exact: true })).toBeVisible();
    await expect(page.getByText("Ph.D.", { exact: true })).toBeVisible();
    const card = page.getByRole("region", { name: "Timeline visualization" });
    const box = await card.boundingBox();
    expect(box?.width).toBeLessThanOrEqual(375);
  });
}

// The shared font stack falls back to whatever system font a visitor's host
// resolves, and some set wider than others. Home sizes its one column to its
// widest pane's content, so a timeline whose years or filters cannot fit
// under a wider font pushes every pane beside it off the screen. Widening the
// timeline's text here stands in for that font on any host.
for (const viewport of [
  { name: "phone", width: 345, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
]) {
  test(`host-composed timeline keeps Home's panes on a ${viewport.name} under a wider font`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openTimeline(page, "");
    const timeline = page.getByRole("region", {
      name: "Educated and Experienced",
    });
    const awards = page.getByRole("region", { name: "Selected awards" });
    await expect(
      timeline.getByRole("region", { name: "Timeline visualization" }),
    ).toBeVisible();
    await expect(awards).toBeVisible();
    // llmlint: ignore-block[tests_mirror_real_usage] This stands in for a visitor whose host resolves the shared font stack to a wider system font, a platform condition no click, key or navigation can reach; it widens only the timeline's text and leaves every interaction and assertion on the real composed page.
    await timeline.evaluate((pane) => {
      pane.style.letterSpacing = "0.08em";
    });
    // llmlint: ignore-end[tests_mirror_real_usage]
    for (const pane of [timeline, awards]) {
      const box = await pane.boundingBox();
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
        viewport.width + 1,
      );
    }
  });
}

// The standalone remote ships no shell chrome, so what a visitor sees of the
// shared theme is the page behind the timeline: its paper canvas, its ink text,
// and the type both inherit. Asserting the painted document rather than the
// custom properties keeps this failing only when the visitor's page changes.
test("standalone remote loads the shared design-system foundation", async ({
  page,
}) => {
  await openTimeline(page, "remotes/timeline/");
  await expect(
    page.getByRole("region", { name: "Educated and Experienced" }),
  ).toBeVisible();
  const canvas = page.getByRole("document");
  await expect(canvas).toHaveCSS(
    "font-family",
    'Inter, "Segoe UI", system-ui, -apple-system, Helvetica, Arial, sans-serif',
  );
  await expect(canvas).toHaveCSS("background-color", "rgb(251, 252, 253)");
  await expect(canvas).toHaveCSS("color", "rgb(28, 39, 48)");
});

for (const renderPath of renderPaths)
  test(`${renderPath.name} marks only its filter, with no icon on any row`, async ({
    page,
  }) => {
    await openTimeline(page, renderPath.url);
    const chart = page.getByLabel("Education and employment by year");
    await expect(chart).toBeVisible();
    await expectIcon(
      page,
      page.getByRole("group", { name: "Filters:" }),
      "filter",
    );
    expect(await expectIconsAudited(page, chart)).toEqual([]);
  });
