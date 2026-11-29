import { expect, type Locator, type Page } from "@playwright/test";

const offered = [
  { name: "Email", href: /^mailto:[^@\s]+@[^@\s]+$/ },
  { name: "LinkedIn", href: /^https:\/\/www\.linkedin\.com\// },
  { name: "GitHub", href: /^https:\/\/github\.com\// },
];

/**
 * Asserts the header's and the footer's contact links are exactly Email (a
 * `mailto:` link), LinkedIn and GitHub, in that order, each named. The compact
 * header folds its links behind its menu, so this opens it first.
 */
export async function expectOnlyOfferedContactLinks(page: Page) {
  const menu = page
    .getByRole("banner")
    .getByRole("button", { name: "Menu", exact: true });
  if (await menu.isVisible()) await menu.click();
  const contactLists: ReadonlyArray<[string, Locator]> = [
    ["header", page.getByRole("banner").getByRole("list", { name: "Contact" })],
    [
      "footer",
      page
        .getByRole("contentinfo")
        .getByRole("list", { name: "Contact links" }),
    ],
  ];
  for (const [where, list] of contactLists) {
    const links = list.getByRole("link");
    await expect(links, `${where} contact links`).toHaveCount(offered.length);
    for (const [index, { name, href }] of offered.entries()) {
      await expect(links.nth(index), `${where} ${name}`).toHaveAccessibleName(
        name,
      );
      await expect(links.nth(index), `${where} ${name}`).toHaveAttribute(
        "href",
        href,
      );
    }
  }
  if (await menu.isVisible()) await menu.click();
}
