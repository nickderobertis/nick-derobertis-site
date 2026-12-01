import type { Skill } from "@site/data-access-core";
import { describe, expect, it } from "vitest";
import { skills } from "./data";
import { buildSkillTree, displayName, type SkillTreeNode } from "./skills";

function skill(id: string, parents: string[] = [], extra: Partial<Skill> = {}) {
  return {
    display_case: "preserve",
    id,
    level: 3,
    name: id,
    related_skill_ids: parents,
    ...extra,
  } satisfies Skill;
}

const categories = [
  "programming",
  "data-science",
  "frameworks",
  "dev-ops",
  "presentation",
  "other",
  "iot",
].map((id) => skill(id));

function rows(nodes: readonly SkillTreeNode[], path: string[] = []): string[] {
  return nodes.flatMap((node) => {
    const here = [...path, node.title];
    return [here.join(" > "), ...rows(node.children, here)];
  });
}

describe("skill tree boundary", () => {
  it("preserves a valid empty domain", () => {
    expect(buildSkillTree([])).toEqual({
      children: [],
      skillCount: 0,
      title: "Skills",
    });
  });

  it("rejects a domain without the required navigation categories", () => {
    expect(() =>
      buildSkillTree([
        {
          children: [],
          id: "programming",
          level: 5,
          listed: true,
          name: "Programming",
        },
      ]),
    ).toThrow("Skills data is missing category data-science");
  });

  it("rejects a domain that nests a skill inside itself", () => {
    expect(() =>
      buildSkillTree([
        ...categories,
        skill("parsing", ["programming", "lxml"]),
        skill("lxml", ["parsing"]),
      ]),
    ).toThrow("Skills data nests parsing inside itself");
  });

  it("files each listed skill under every parent it names, highest level first", () => {
    const tree = buildSkillTree([
      ...categories,
      skill("python", ["programming"], { level: 2 }),
      skill("pandas", ["frameworks", "python", "python"], { level: 4 }),
      skill("hidden", ["programming"], { listed: false }),
      skill("orphan"),
    ]);

    expect(rows(tree.children)).toEqual([
      "programming",
      "programming > python",
      "programming > python > pandas",
      "data-science",
      "frameworks",
      "frameworks > pandas",
      "dev-ops",
      "presentation",
      "other",
      "iot",
    ]);
    // Python and pandas are shown, pandas once though two groups list it; the
    // categories, the unlisted skill and the orphan nothing leads to are not.
    expect(tree.skillCount).toBe(2);
  });
});

describe("display names", () => {
  it("title-cases a standard name, a hyphenated word included", () => {
    expect(
      displayName(
        skill("x", [], {
          display_case: "standard",
          name: "web-scraping tools",
        }),
      ),
    ).toBe("Web-Scraping Tools");
    expect(
      displayName(
        skill("x", [], { display_case: undefined, name: "data munging" }),
      ),
    ).toBe("Data Munging");
  });

  it("keeps a preserved name exactly as the CV writes it", () => {
    expect(
      displayName(
        skill("x", [], { display_case: "preserve", name: "gRPC/protobuf" }),
      ),
    ).toBe("gRPC/protobuf");
  });

  it("keeps the first word of a preserve-first-word name and title-cases the rest", () => {
    expect(
      displayName(
        skill("x", [], {
          display_case: "preserve_first_word",
          name: "Bloomberg terminal",
        }),
      ),
    ).toBe("Bloomberg Terminal");
    expect(
      displayName(
        skill("x", [], { display_case: "preserve_first_word", name: "CLI" }),
      ),
    ).toBe("CLI");
  });
});

describe("the committed CV domain", () => {
  const tree = buildSkillTree(skills);

  it("opens on the live site's seven categories, in its order and case", () => {
    expect(tree.title).toBe("Skills");
    // The skills the seven categories lead to, each once: not the twelve soft
    // skills no parent link reaches, nor a category that is not also a group.
    expect(tree.skillCount).toBe(183);
    expect(tree.children.map((category) => category.title)).toEqual([
      "Programming",
      "Data Science",
      "Frameworks",
      "Dev-Ops",
      "Presentation",
      "Other",
      "IoT",
    ]);
    expect(tree.children[0]).toMatchObject({
      experience: "High Aptitude",
      firstUsed: "2012-09-01",
      hours: 21724.285714285714,
      level: 5,
      title: "Programming",
    });
  });

  it("nests groups inside categories, six levels deep at most", () => {
    const all = rows(tree.children);
    expect(all).toHaveLength(1262);
    expect(Math.max(...all.map((row) => row.split(" > ").length))).toBe(6);
    expect(all).toContain(
      "Programming > Software Development > Back-End Development > Flask",
    );
  });

  it("lists no skill the CV files only under soft skills", () => {
    const names = new Set(rows(tree.children).flatMap((r) => r.split(" > ")));
    for (const name of ["Communication", "Leadership", "Research"])
      expect(names.has(name)).toBe(false);
  });
});
