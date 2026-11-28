import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import {
  privacyProblemsIn,
  readPageSnapshot,
  refusedContactValues,
} from "./contact-privacy.ts";

// The audit `shell:e2e` runs over every route and remote, proved here against
// committed fixture pages: each one carries one thing the site refuses, and one
// carries only what it admits.

const fixtures = join(import.meta.dirname, "fixtures", "contact-privacy");

// A made-up contact record, read through the same reader as the real data, so
// these prove the audit refuses whatever street line and phone the data holds.
const synthetic = refusedContactValues(
  { cvData: ["cv-data"], siteContent: [] },
  fixtures,
);

/** Loads a committed fixture page as the document, then audits it. */
function auditFixture(name: string): string[] {
  const html = readFileSync(join(fixtures, "pages", `${name}.html`), "utf8");
  const parsed = new DOMParser().parseFromString(html, "text/html");
  document.replaceChild(
    document.importNode(parsed.documentElement, true),
    document.documentElement,
  );
  return privacyProblemsIn(readPageSnapshot(), synthetic);
}

beforeAll(() => {
  // jsdom does no layout, so it has no innerText; every fixture page renders
  // all of its text, so its textContent is the text a browser would render.
  Object.defineProperty(HTMLElement.prototype, "innerText", {
    configurable: true,
    get(this: HTMLElement) {
      return this.textContent ?? "";
    },
  });
});

afterAll(() => {
  Reflect.deleteProperty(HTMLElement.prototype, "innerText");
});

test("the reader takes the street line and phone from contact fields, not an office", () => {
  expect(synthetic).toEqual({
    streets: ["100 Example Street"],
    phones: ["(202) 555-0147"],
  });
});

test("the reader also takes them from the site's own content, skipping specs", () => {
  expect(
    refusedContactValues(
      { cvData: ["cv-data"], siteContent: ["site-content"] },
      fixtures,
    ),
  ).toEqual({
    streets: ["100 Example Street", "200 Sample Avenue"],
    phones: ["(202) 555-0147", "202 555 0188"],
  });
});

test.each([
  ["tel-link", "renders a tel: link tel:+12025550199"],
  ["phone-number", "renders text shaped like a phone number"],
  ["street-line", "renders the contact street line in its text"],
  [
    "maps-link",
    "renders a link to a map service https://www.google.com/maps/search/?api=1&query=Springfield",
  ],
])("the audit refuses a page with a %s", (fixture, problem) => {
  expect(auditFixture(fixture)).toContain(problem);
});

test("the audit admits a page showing only a university's city and state", () => {
  expect(auditFixture("university-location")).toEqual([]);
});

test("the audit refuses a contact value carried only in an attribute", () => {
  expect(
    privacyProblemsIn(
      {
        text: "Reach out",
        hrefs: [],
        attributes: ["Visit 100 Example Street", "call 202.555.0147"],
      },
      synthetic,
    ),
  ).toEqual([
    "carries the contact street line in an attribute",
    "carries the contact phone number in an attribute",
  ]);
});

test("the audit refuses the contact phone in text and skips a too-short one", () => {
  expect(
    privacyProblemsIn(
      { text: "Phone 202 555 0147", hrefs: [], attributes: [] },
      { streets: [], phones: ["(202) 555-0147", "x12"] },
    ),
  ).toEqual([
    "renders text shaped like a phone number",
    "renders the contact phone number in its text",
  ]);
});
