import { readFileSync } from "node:fs";
import { siteBase } from "@site/data-access-core/site";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  areaCards,
  carouselStories,
  contact,
  readPaneState,
  story,
} from "./home";

describe("HOME content boundary", () => {
  it("defaults to happy and accepts every supported state", () => {
    expect(readPaneState("")).toBe("happy");
    for (const state of ["happy", "empty", "loading", "error"])
      expect(readPaneState(`?state=${state}`)).toBe(state);
  });

  it("turns an untrusted state into a visible error state", () => {
    expect(readPaneState("?state=surprise")).toBe("error");
  });

  it("provides all marketing domains from one typed source", () => {
    expect(siteBase).toBe("/nick-derobertis-site");
    expect(carouselStories.map(({ image }) => image)).toEqual([
      "software-engineering-banner",
      "finance-research-banner",
      "data-science-banner",
      "teaching-banner",
    ]);
    expect(areaCards.map(({ link }) => link)).toEqual([
      "/software",
      "/courses",
      "/research",
    ]);
    expect(story.link).toBe("/bio");
    expect(contact.channels.map(({ kind }) => kind)).toEqual([
      "email",
      "linkedin",
      "github",
    ]);
  });

  it("keeps internal links aligned with the shell route contract", () => {
    const routes = z
      .array(z.object({ path: z.string() }))
      .parse(JSON.parse(readFileSync("apps/shell/src/routes.json", "utf8")));
    const routePaths = new Set(routes.map(({ path }) => path));
    const links = [
      ...carouselStories.map(({ link }) => link),
      ...areaCards.map(({ link }) => link),
      story.link,
    ];
    // A fragment link lands on a route's own section, so its path is checked.
    expect(
      links
        .map((link) => link.replace(/#.*/, ""))
        .filter((path) => !routePaths.has(path)),
    ).toEqual([]);
  });
});
