import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";

/**
 * The site shows a visitor three ways to reach Nick — Email, LinkedIn and
 * GitHub — and never a phone number or a postal address. This module holds the
 * two halves of that rule a page is judged by: which contact links the header
 * and footer offer, and which personal contact details no page may carry.
 */

/** The personal contact details a page must never show or carry. */
export interface RefusedValues {
  /** Every street line a contact field holds, such as `100 Example Street`. */
  streets: readonly string[];
  /** Every phone number a contact field holds, as written there. */
  phones: readonly string[];
}

/** Where the site's contact details could be recorded. */
export interface ContactSources {
  /** Directories whose JSON files hold the vendored CV data. */
  cvData: readonly string[];
  /** Directories whose TypeScript files hold the site's own content. */
  siteContent: readonly string[];
}

export const siteContactSources: ContactSources = {
  cvData: ["libs/data-access-core/vendor/codegen"],
  siteContent: [
    "libs/data-access-home/src",
    "libs/data-access-core/src",
    "libs/layout/src",
  ],
};

// A field names a phone or an address line by its key. An email address is a
// contact link the site offers, and a course's office location is a room on a
// campus rather than a personal address, so neither key is read.
const phoneKey = /phone|mobile|^tel$/i;
const streetKey = /street|address_?line/i;
const addressKey = /address/i;
const ignoredKey = /email|office/i;

function filesUnder(directory: string, extension: RegExp): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return filesUnder(path, extension);
    return extension.test(name) && !/\.spec\./.test(name) ? [path] : [];
  });
}

function collect(
  key: string,
  value: unknown,
  into: { streets: string[]; phones: string[] },
) {
  if (typeof value !== "string" || !value.trim() || ignoredKey.test(key))
    return;
  if (phoneKey.test(key)) into.phones.push(value.trim());
  else if (streetKey.test(key)) into.streets.push(value.trim());
  // A whole postal address on one line opens with its street line.
  else if (addressKey.test(key))
    into.streets.push((value.split(/,|\n/)[0] ?? "").trim());
}

function walk(
  node: unknown,
  into: { streets: string[]; phones: string[] },
): void {
  if (Array.isArray(node)) for (const item of node) walk(item, into);
  else if (node && typeof node === "object")
    for (const [key, value] of Object.entries(node)) {
      collect(key, value, into);
      walk(value, into);
    }
}

/**
 * Reads every phone number and street line the contact fields of the CV data
 * and the site's own content hold, by the field's name, so this binds the
 * moment either source gains one.
 */
export function refusedContactValues(
  sources: ContactSources = siteContactSources,
  root: string = process.cwd(),
): RefusedValues {
  const found = { streets: [] as string[], phones: [] as string[] };
  // llmlint: ignore[boundary_inputs_validated] Any JSON shape is admissible here: the walk reads only string fields by their key and skips everything else, so there is nothing a schema would refuse.
  for (const directory of sources.cvData)
    for (const file of filesUnder(join(root, directory), /\.json$/))
      walk(JSON.parse(readFileSync(file, "utf8")), found);
  // The site's content is TypeScript object literals; a contact field there is
  // a string property, which this reads by its key the same way.
  const property = /([A-Za-z_]\w*)\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  for (const directory of sources.siteContent)
    for (const file of filesUnder(join(root, directory), /\.tsx?$/))
      for (const [, key = "", value] of readFileSync(file, "utf8").matchAll(
        property,
      ))
        collect(key, value, found);
  return {
    streets: [...new Set(found.streets.filter(Boolean))],
    phones: [...new Set(found.phones.filter(Boolean))],
  };
}

/** Ten digits in any common grouping, with an optional `+1` country code. */
const phoneShape =
  /(?<![\d-])(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}(?![\d-])/;

/** Hosts and paths that are a map service's. */
const mapsLink =
  /^https?:\/\/(?:[\w-]+\.)*(?:maps\.google\.[a-z.]+|google\.[a-z.]+\/maps|goo\.gl\/maps|maps\.app\.goo\.gl|maps\.apple\.com|bing\.com\/maps|openstreetmap\.org|waze\.com|mapquest\.com)/i;

/**
 * Everything on the page that refuses the rule: a `tel:` link, a link to a map
 * service, text shaped like a phone number, or a refused value in the page's
 * rendered text or in any element's attributes.
 */
// llmlint: ignore-block[e2e_uses_accessible_selectors] This is a page audit over every link, every attribute and all rendered text, hidden ones included, which no accessible locator can enumerate.
export async function privacyProblems(
  page: Page,
  refused: RefusedValues,
): Promise<string[]> {
  const { text, hrefs, attributes } = await page.evaluate(() => ({
    // biome-ignore lint/performance/useDomNodeTextContent: What a visitor is shown is the subject, and only innerText is the rendered text; textContent also reads script, template and hidden markup.
    text: document.body.innerText,
    hrefs: [...document.querySelectorAll("a[href], area[href]")].map(
      (element) => element.getAttribute("href") ?? "",
    ),
    attributes: [...document.querySelectorAll("*")].flatMap((element) =>
      [...element.attributes].map(({ value }) => value),
    ),
  }));
  const problems: string[] = [];
  for (const href of hrefs) {
    if (/^\s*tel:/i.test(href)) problems.push(`renders a tel: link ${href}`);
    if (mapsLink.test(href.trim()))
      problems.push(`renders a link to a map service ${href}`);
  }
  const phone = phoneShape.exec(text);
  if (phone) problems.push(`renders text shaped like a phone number`);
  const digits = (value: string) => value.replace(/\D/g, "");
  const lowerText = text.toLowerCase();
  for (const street of refused.streets) {
    const needle = street.toLowerCase();
    if (lowerText.includes(needle))
      problems.push("renders the contact street line in its text");
    if (attributes.some((value) => value.toLowerCase().includes(needle)))
      problems.push("carries the contact street line in an attribute");
  }
  for (const number of refused.phones) {
    const needle = digits(number);
    if (needle.length < 7) continue;
    if (digits(text).includes(needle))
      problems.push("renders the contact phone number in its text");
    if (attributes.some((value) => digits(value).includes(needle)))
      problems.push("carries the contact phone number in an attribute");
  }
  return [...new Set(problems)];
}
// llmlint: ignore-end[e2e_uses_accessible_selectors]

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
  for (const [where, list] of [
    ["header", page.getByRole("banner").getByRole("list", { name: "Contact" })],
    [
      "footer",
      page
        .getByRole("contentinfo")
        .getByRole("list", { name: "Contact links" }),
    ],
  ] as const) {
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
