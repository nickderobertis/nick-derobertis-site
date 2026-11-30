import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { contrastViolations } from "@site/e2e-harness";
import live from "./fixtures/live-skill-rows.json" with { type: "json" };
import softSkills from "./fixtures/unlisted-soft-skills.json" with {
  type: "json",
};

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

/** What every row's hours line reads, whether or not the CV records them. */
const HOURS_LINE =
  /^(Est\. Hours: \d{1,3}(,\d{3})*|Hours not recorded), (First used: \d+ years ago|First use not recorded)$/;

async function openDropdowns(page: Page, url: string) {
  await page.goto(url);
  await page.getByRole("button", { name: "View Dropdowns" }).click();
  return page.getByRole("list", { name: "Skills by category" });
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
  // llmlint: ignore[e2e_uses_accessible_selectors] A role locator matches at any depth, and the same named row is nested inside another category too; only a child combinator says "a top-level row", so the rows are narrowed by it and then found by their accessible name.
  return tree
    .locator(":scope > li > button")
    .filter({ hasText: new RegExp(`^${name} ?Level`) });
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

/**
 * Asserts a row shows its level bar drawn to its level and its hours line.
 * The bar is drawn for a sighted visitor and hidden from a screen reader,
 * which reads the level written beside it, so both are checked.
 */
async function expectRowFacts(item: Locator, level: number, hours: string) {
  await expect(item).toContainText(`Level ${level} of 5.`);
  // llmlint: ignore[e2e_uses_accessible_selectors] The level bar is decorative and aria-hidden, because the level it draws is written out for a screen reader; what is asserted is that a sighted visitor sees it, drawn to that level's share, so it can only be reached by its class.
  const bar = item.locator(".skill-level-bar > span").first();
  await expect(bar).toBeVisible();
  const share = await bar.evaluate(
    (fill) =>
      fill.getBoundingClientRect().width /
      (fill.parentElement as HTMLElement).getBoundingClientRect().width,
  );
  expect(share).toBeCloseTo(level / 5, 2);
  await expect(item.getByText(hours, { exact: true }).first()).toBeVisible();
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
      // llmlint: ignore[e2e_uses_accessible_selectors,tests_mirror_real_usage] The assertion is about the whole rendered hierarchy, over twelve hundred rows: one read of the page the browser rendered, walking each list item up through the lists it sits in, is what gives every row's parent path, where a locator per row would only give it a name.
      const rendered = await tree.evaluate((root) =>
        [...root.querySelectorAll("li")].map((item) => {
          const path: string[] = [];
          for (
            let at: Element | null = item;
            at && root.contains(at);
            at = at.parentElement?.closest("li") ?? null
          )
            path.unshift(
              at.querySelector(":scope > .skill-row .skill-row-name")
                ?.textContent ?? "",
            );
          const facts = item.querySelector(":scope > .skill-row");
          return {
            path,
            bar: (
              facts?.querySelector(".skill-level-bar > span") as HTMLElement
            )?.style.width,
            hours: facts?.querySelector(".skill-row-facts")?.textContent,
          };
        }),
      );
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
      // And every one of them shows a level bar and an hours line.
      for (const { path, bar, hours } of rendered) {
        expect(bar, key(path)).toMatch(/^(20|40|60|80|100)%$/);
        expect(hours, key(path)).toMatch(HOURS_LINE);
      }
      // The soft skills the CV files under Other are not on the live site, and
      // with every branch open, not one of them is named anywhere in the tree.
      const shown = new Set(
        rendered.flatMap((r) => r.path).map((name) => name.toLowerCase()),
      );
      expect(
        softSkills.names.filter((name) => shown.has(name.toLowerCase())),
      ).toEqual([]);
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
        .getByRole("img", { name: /^The bars represent/ });
      await expect(info).toHaveAccessibleName(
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
      const tree = await openDropdowns(page, renderPath.url);
      await page.getByRole("button", { name: "View Dropdowns" }).focus();
      await page.keyboard.press("Tab");
      await expect(category(tree, "Programming")).toBeFocused();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      const programming = group(tree, "Programming");
      await expect(branch(programming, "Software Development")).toBeFocused();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      await expect(
        branch(
          group(programming, "Software Development"),
          "Back-End Development",
        ),
      ).toBeFocused();
      await page.keyboard.press("Space");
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
        const tree = await openDropdowns(page, renderPath.url);
        await page.getByRole("button", { name: "View Dropdowns" }).focus();
        for (const name of live.rows
          .filter((path) => path.length === 1)
          .map(([name]) => name as string)) {
          await page.keyboard.press("Tab");
          const row = category(tree, name);
          await expect(row).toBeFocused();
          const ring = await row.evaluate((element) => {
            const style = getComputedStyle(element);
            return {
              style: style.outlineStyle,
              width: Number.parseFloat(style.outlineWidth),
              color: style.outlineColor,
              surface: getComputedStyle(element.closest("section") as Element)
                .backgroundColor,
            };
          });
          expect(ring.style).toBe("solid");
          expect(ring.width).toBeGreaterThanOrEqual(2);
          expect(ring.color).not.toBe(ring.surface);
        }
      });
    });
