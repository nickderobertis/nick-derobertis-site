import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { contrastViolations } from "@site/e2e-harness";
import { live, liveCategories } from "./live-snapshot";
import { unreachedSkillNames } from "./unreached-skills";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design, as CLAUDE.md's Journeys section records: `skills:e2e` depends on
// the production prerender, and scripts/serve/serve-e2e.mjs serves those built
// bytes, so every journey here drives the bundle a visitor receives.

// The dropdown view is the live site's skill tree: every category opens its
// groups and skills in place beneath it, as deep as the CV nests them. The
// committed snapshot is every row of the live site's dropdown view, read off
// https://nickderobertis.com with every branch opened, as the path of names
// from its category down to it, in the live page's order.

const renderPaths = [
  { name: "host-composed", url: "" },
  { name: "standalone remote", url: "remotes/skills/" },
];

/**
 * What every row's facts line reads — its hours, then its first use — whether
 * or not the CV records them.
 */
const HOURS_AND_FIRST_USE_LINE =
  /^(Est\. Hours: \d{1,3}(,\d{3})*|Hours not recorded), (First used: \d+ years ago|First use not recorded)$/;

async function openDropdowns(page: Page, url: string) {
  await page.goto(url);
  await page.getByRole("button", { name: "View Dropdowns" }).click();
  return page.getByRole("list", { name: "Skills by category" });
}

/**
 * Opens the dropdown view the way a keyboard visitor does: from the top of
 * the page, Tab until the "View Dropdowns" toggle has focus, then press Enter.
 * Focus stays on the toggle; one more Tab reaches the info marker, which opens
 * its tooltip, and the tree's rows follow it in Tab order.
 */
async function openDropdownsByKeyboard(page: Page, url: string) {
  await page.goto(url);
  const toggle = page.getByRole("button", { name: "View Dropdowns" });
  for (
    let presses = 0;
    presses < 80 &&
    !(await toggle.evaluate((element) => element === document.activeElement));
    presses++
  )
    await page.keyboard.press("Tab");
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Enter");
  const tree = page.getByRole("list", { name: "Skills by category" });
  await expect(tree).toBeVisible();
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "About this view" }),
  ).toBeFocused();
  await expect(page.getByRole("tooltip")).toBeVisible();
  return tree;
}

/** The row that opens, by the skill it names, inside `scope`. */
function branch(scope: Locator | Page, name: string) {
  return scope.getByRole("button", { name: new RegExp(`^${name} Level`) });
}

/**
 * A category's own row. The tree cross-lists categories — Data Science and
 * Dev-Ops are groups inside Programming as well — so a category is the row of
 * that name among the tree's top-level rows only.
 */
function category(tree: Locator, name: string) {
  return (
    tree
      // llmlint: ignore[e2e_uses_accessible_selectors] A role locator matches at any depth, and the same named row is nested inside another category too, while a list's nesting depth has no accessible name or attribute to select by; only a child combinator says "a top-level row", so the rows are narrowed by it and then found by their accessible name.
      .locator(":scope > li > button")
      .filter({ hasText: new RegExp(`^${name} ?Level`) })
  );
}

/** The rows a branch has opened beneath it. */
function group(scope: Locator | Page, name: string) {
  return scope.getByRole("list", { name: `${name} skills` });
}

/** One row of a group, a leaf or a branch, by the skill it names. */
function row(list: Locator, name: string) {
  return list
    .getByRole("listitem")
    .filter({ hasText: new RegExp(`^${name} ?Level`) })
    .first();
}

/** One row of the tree as the accessibility tree reads it. */
interface RenderedRow {
  readonly path: readonly string[];
  readonly level: number;
  readonly facts: string;
}

/**
 * Reads every row of the tree, in order, from the tree's accessibility
 * snapshot: each row is a list item whose button, or whose own text when it
 * opens nothing, reads "<name> Level <n> of 5. <facts>", and its parent path
 * is the rows whose lists it is nested in, as the snapshot indents them.
 */
function rowsOf(snapshot: string): RenderedRow[] {
  const rows: RenderedRow[] = [];
  const open: { indent: number; name: string }[] = [];
  for (const line of snapshot.split("\n")) {
    const entry =
      /^( *)- (listitem: |'?button )"?(.*?)"?(?: \[expanded\])?'?:?$/.exec(
        line,
      );
    if (!entry || !/ ?Level [1-5] of 5\./.test(entry[3] ?? "")) continue;
    // A button sits one step inside its list item; a row that opens nothing
    // is the list item itself. Both are measured from the list item.
    const indent =
      (entry[1]?.length ?? 0) - (entry[2]?.startsWith("listitem") ? 0 : 2);
    const row = /^(.+?) ?Level ([1-5]) of 5\. ?(.+)$/.exec(entry[3] ?? "");
    if (!row?.[1] || !row[2] || !row[3])
      throw new Error(`Unreadable tree row: ${line}`);
    while ((open.at(-1)?.indent ?? -1) >= indent) open.pop();
    open.push({ indent, name: row[1] });
    rows.push({
      path: open.map((ancestor) => ancestor.name),
      level: Number(row[2]),
      facts: row[3],
    });
  }
  return rows;
}

/**
 * Asserts a row shows its level bar drawn to its level and its hours line.
 * The bar is drawn for a sighted visitor and hidden from a screen reader,
 * which reads the level written beside it, so both are checked.
 */
async function expectRowFacts(item: Locator, level: number, factsLine: string) {
  await expect(item).toContainText(`Level ${level} of 5.`);
  // llmlint: ignore[e2e_uses_accessible_selectors] The level bar is decorative and aria-hidden, because the level it draws is written out for a screen reader; what is asserted is that a sighted visitor sees it, drawn to that level's share, so its track can only be reached by its class.
  const track = item.locator(".skill-level-bar").first();
  // llmlint: ignore[e2e_uses_accessible_selectors] The bar's fill is inside that aria-hidden track and has no accessible surface either; its width against the track's is the level a sighted visitor sees.
  const fill = track.locator(":scope > span");
  await expect(fill).toBeVisible();
  const [trackBox, fillBox] = [
    await track.boundingBox(),
    await fill.boundingBox(),
  ];
  if (!trackBox || !fillBox) throw new Error("A level bar is not laid out");
  const share = fillBox.width / trackBox.width;
  expect(share).toBeCloseTo(level / 5, 2);
  await expect(
    item.getByText(factsLine, { exact: true }).first(),
  ).toBeVisible();
}

for (const renderPath of renderPaths) {
  test.describe(renderPath.name, () => {
    test("renders the live site's whole hierarchy, every name, category and parent path", async ({
      page,
    }) => {
      const tree = await openDropdowns(page, renderPath.url);
      // Open every branch, by a real click, until none is left closed.
      const closed = tree.getByRole("button", { expanded: false });
      for (let opened = 0; (await closed.count()) > 0; opened++) {
        expect(opened, "more branches than the live tree has").toBeLessThan(
          live.rows.length,
        );
        await closed.first().click();
      }
      const rendered = rowsOf(await tree.ariaSnapshot());
      const barWidths = await tree
        // llmlint: ignore[e2e_uses_accessible_selectors] The level bar is decorative and aria-hidden, because the level it draws is written out for a screen reader, so the width it is drawn at has no accessible surface; one read of every bar, in the order the rows are listed, is the narrowest that shows each row draws its own level.
        .locator(".skill-level-bar > span")
        .evaluateAll((fills) => fills.map((fill) => fill.style.width));
      const key = (path: readonly string[]) => path.join(" > ");
      // The categories, in the live dropdown view's order and case.
      expect(
        rendered.filter((r) => r.path.length === 1).map((r) => r.path),
      ).toEqual(live.rows.filter((path) => path.length === 1));
      // Every row the live site lists sits under the same category and parent
      // path, spelled the same: the same rows, no more and no fewer.
      expect(rendered).toHaveLength(live.rows.length);
      expect(rendered.map((r) => key(r.path)).sort()).toEqual(
        live.rows.map(key).sort(),
      );
      // And every one of them shows a level bar drawn to its level, and its
      // hours and first-use line.
      expect(barWidths).toEqual(rendered.map((r) => `${r.level * 20}%`));
      for (const { path, facts } of rendered)
        expect(facts, key(path)).toMatch(HOURS_AND_FIRST_USE_LINE);
      // The skills no category leads to in the CV are not on the live site,
      // and with every branch open, not one of them is named in the tree.
      const unreached = unreachedSkillNames();
      expect(unreached.length).toBeGreaterThan(0);
      const shown = new Set(
        rendered.flatMap((r) => r.path).map((name) => name.toLowerCase()),
      );
      expect(unreached.filter((name) => shown.has(name.toLowerCase()))).toEqual(
        [],
      );
      // The page's summary counts exactly the skills the categories open onto,
      // each once however many groups list it, and the categories it names.
      const skillsBeneath = new Set(
        rendered.filter((r) => r.path.length > 1).map((r) => r.path.at(-1)),
      );
      await expect(
        page.getByText(
          `Browse ${skillsBeneath.size} skills in ${liveCategories.length} categories.`,
        ),
      ).toBeVisible();
    });

    test("keeps two branches open together, and its info marker describes their rows", async ({
      page,
    }) => {
      const tree = await openDropdowns(page, renderPath.url);
      await category(tree, "Programming").click();
      await category(tree, "Dev-Ops").click();

      await expect(category(tree, "Programming")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      await expect(category(tree, "Dev-Ops")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      const programming = group(tree, "Programming");
      const devOps = group(tree, "Dev-Ops");
      await expect(branch(programming, "Software Development")).toBeVisible();
      await expect(branch(devOps, "AWS")).toBeVisible();
      await expectRowFacts(
        row(devOps, "Docker"),
        4,
        "Est. Hours: 1,040, First used: 10 years ago",
      );

      // The note names the bars and the hours, and the rows show both.
      const info = page
        .getByRole("region", { name: "Skills options" })
        .getByRole("button", { name: "About this view" });
      await expect(info).toHaveAccessibleDescription(
        "The bars represent a self-evaluation of skill level from 1 to 5, and each row's Est. Hours is the estimated time spent using that skill. For more information, such as relevant project experience, please contact me.",
      );
      await expectRowFacts(
        tree.getByRole("listitem").first(),
        5,
        "Est. Hours: 21,724, First used: 14 years ago",
      );
    });

    test("closes a branch and opens it again without disturbing the other", async ({
      page,
    }) => {
      const tree = await openDropdowns(page, renderPath.url);
      await category(tree, "Programming").click();
      await category(tree, "Data Science").click();
      await branch(group(tree, "Programming"), "Software Development").click();

      await category(tree, "Programming").click();
      await expect(category(tree, "Programming")).toHaveAttribute(
        "aria-expanded",
        "false",
      );
      await expect(group(tree, "Programming")).toHaveCount(0);
      await expect(
        branch(group(tree, "Data Science"), "Statistics"),
      ).toBeVisible();

      await category(tree, "Programming").click();
      await expect(category(tree, "Programming")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      const reopened = group(tree, "Programming");
      await expect(branch(reopened, "Software Development")).toHaveAttribute(
        "aria-expanded",
        "false",
      );
      await branch(reopened, "Software Development").click();
      await expect(
        branch(group(reopened, "Software Development"), "Back-End Development"),
      ).toBeVisible();
    });
  });
}

/**
 * Asserts the focused row draws a visible focus ring: a solid outline at
 * least 2px wide, in a colour other than the pane it sits on.
 */
async function expectFocusRing(page: Page, focused: Locator) {
  const surface = await page
    .getByRole("region", { name: "Skills dropdown browser" })
    .evaluate((pane) => getComputedStyle(pane).backgroundColor);
  const ring = await focused.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      style: style.outlineStyle,
      width: Number.parseFloat(style.outlineWidth),
      color: style.outlineColor,
    };
  });
  expect(ring.style).toBe("solid");
  expect(ring.width).toBeGreaterThanOrEqual(2);
  expect(ring.color).not.toBe(surface);
}

/** Programming, then Software Development, then Back-End Development's Flask. */
async function expectThreeLevelsOpen(tree: Locator) {
  const programming = group(tree, "Programming");
  const software = group(programming, "Software Development");
  const backEnd = group(software, "Back-End Development");
  for (const opened of [
    category(tree, "Programming"),
    branch(programming, "Software Development"),
    branch(software, "Back-End Development"),
  ])
    await expect(opened).toHaveAttribute("aria-expanded", "true");
  await expectRowFacts(
    row(software, "Back-End Development"),
    5,
    "Est. Hours: 9,990, First used: 14 years ago",
  );
  await expectRowFacts(
    row(backEnd, "Flask"),
    5,
    "Est. Hours: 1,225, First used: 10 years ago",
  );
  await expectRowFacts(
    row(backEnd, "FastAPI"),
    5,
    "Est. Hours: 3,136, First used: 6 years ago",
  );
}

for (const renderPath of renderPaths)
  test.describe(`${renderPath.name} at 375px`, () => {
    test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

    test("opens a path three levels deep by pointer", async ({ page }) => {
      const tree = await openDropdowns(page, renderPath.url);
      await category(tree, "Programming").click();
      await branch(group(tree, "Programming"), "Software Development").click();
      await branch(
        group(group(tree, "Programming"), "Software Development"),
        "Back-End Development",
      ).click();
      await expectThreeLevelsOpen(tree);
    });

    test("opens a path three levels deep by touch", async ({ page }) => {
      const tree = await openDropdowns(page, renderPath.url);
      await category(tree, "Programming").tap();
      await branch(group(tree, "Programming"), "Software Development").tap();
      await branch(
        group(group(tree, "Programming"), "Software Development"),
        "Back-End Development",
      ).tap();
      await expectThreeLevelsOpen(tree);
      const box = await tree.boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(375);
    });

    test("opens a path three levels deep by keyboard", async ({ page }) => {
      const tree = await openDropdownsByKeyboard(page, renderPath.url);
      const programming = group(tree, "Programming");
      // Each Tab lands on the next row down the path, the category and then
      // each nested row it opened, and each shows its focus ring.
      const path: ReadonlyArray<readonly [row: Locator, key: string]> = [
        [category(tree, "Programming"), "Enter"],
        [branch(programming, "Software Development"), "Enter"],
        [
          branch(
            group(programming, "Software Development"),
            "Back-End Development",
          ),
          "Space",
        ],
      ];
      for (const [reached, key] of path) {
        await page.keyboard.press("Tab");
        await expect(reached).toBeFocused();
        await expectFocusRing(page, reached);
        await page.keyboard.press(key);
      }
      await expectThreeLevelsOpen(tree);
    });
  });

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
])
  for (const renderPath of renderPaths)
    test.describe(`${renderPath.name} at ${viewport.width}px`, () => {
      test.use({ viewport });

      test("holds axe's rules with branches open", async ({ page }) => {
        const tree = await openDropdowns(page, renderPath.url);
        await category(tree, "Programming").click();
        await branch(
          group(tree, "Programming"),
          "Software Development",
        ).click();
        await category(tree, "Other").click();

        expect(await contrastViolations(page)).toEqual([]);
        const { violations } = await new AxeBuilder({ page })
          // llmlint: ignore[e2e_uses_accessible_selectors] AxeBuilder.include takes CSS selectors by design and accepts no role or accessible-name locator; this one names the skills pane, so the host page's other panes are left to their own journeys.
          .include(".skills-pane")
          .analyze();
        expect(
          violations.map(({ id, nodes }) => ({ id, nodes: nodes.length })),
        ).toEqual([]);
        // Every row that opens says whether it is open.
        const rows = tree.getByRole("button");
        const count = await rows.count();
        expect(count).toBeGreaterThan(7);
        for (let index = 0; index < count; index++)
          await expect(rows.nth(index)).toHaveAttribute(
            "aria-expanded",
            /^(true|false)$/,
          );
      });

      test("reaches every category by Tab, each with a visible focus ring", async ({
        page,
      }) => {
        const tree = await openDropdownsByKeyboard(page, renderPath.url);
        for (const name of liveCategories) {
          await page.keyboard.press("Tab");
          const row = category(tree, name);
          await expect(row).toBeFocused();
          await expectFocusRing(page, row);
        }
      });
    });
