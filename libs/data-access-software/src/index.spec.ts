import { describe, expect, it } from "vitest";
import { softwareProjects } from "./data";
import {
  formatCount,
  softwareProjectBadges,
  softwareProjectLogoSource,
} from "./index";

const project = softwareProjects[0];
if (!project) throw new Error("the committed software slice lists no project");

describe("a software project's logo source", () => {
  it("names an inline logo by the project it belongs to, ahead of a URL", () => {
    expect(
      softwareProjectLogoSource({
        ...project,
        name: "py-edgar-api",
        logo_base64: "data:image/png;base64,AAAA",
        logo_url: "https://example.org/logo.svg",
      }),
    ).toBe("cv:py-edgar-api:logo_base64");
  });

  it("is the logo URL itself when the CV names only that", () => {
    expect(
      softwareProjectLogoSource({
        ...project,
        logo_base64: undefined,
        logo_url: "https://example.org/logo.svg",
      }),
    ).toBe("https://example.org/logo.svg");
  });

  it("is absent when the CV names no logo", () => {
    expect(
      softwareProjectLogoSource({
        ...project,
        logo_base64: undefined,
        logo_url: undefined,
      }),
    ).toBeUndefined();
  });
});

describe("a count on a card badge", () => {
  it.each([
    [0, "0"],
    [514, "514"],
    [1_000, "1,000"],
    [1_001, "1K"],
    [14_640, "14.6K"],
    [1_000_000, "1,000K"],
    [2_345_678, "2.3M"],
  ])("prints %d as %s, as the live site did", (count, printed) => {
    expect(formatCount(count)).toBe(printed);
  });
});

describe("a card's badges", () => {
  it("lists the release, the commits and the lines of code in that order", () => {
    expect(
      softwareProjectBadges({ version: "0.14.6", commits: 655, loc: 7_043 }),
    ).toEqual(["v0.14.6", "655 Commits", "7K LOC"]);
  });

  it("keeps a version that already reads as one", () => {
    expect(softwareProjectBadges({ version: "v1.3.0" })).toEqual(["v1.3.0"]);
  });

  it.each(["untagged-abc123", "0.0.0-development"])(
    "shows no release for %s",
    (version) => {
      expect(softwareProjectBadges({ version, commits: 3 })).toEqual([
        "3 Commits",
      ]);
    },
  );

  it("shows nothing the CV does not record", () => {
    expect(softwareProjectBadges({})).toEqual([]);
  });
});
