import { describe, expect, it } from "vitest";
import { research } from "./data";
import { buildResearchProjectModels, joinNames, resourceLabel } from "./index";

describe("research shaping", () => {
  it("resolves project relationships and filters status", () => {
    const models = buildResearchProjectModels(research, "working_paper");
    expect(
      models.every(({ project }) => project.status === "working_paper"),
    ).toBe(true);
    expect(
      models.every(
        ({ categories, coauthors }) =>
          categories.every(Boolean) && coauthors.every(Boolean),
      ),
    ).toBe(true);
    expect(buildResearchProjectModels({}, "working_paper")).toEqual([]);

    const project = research.projects?.[0];
    const category = research.categories?.[0];
    const coauthor = research.coauthors?.[0];
    expect(project).toBeDefined();
    expect(category).toBeDefined();
    expect(coauthor).toBeDefined();
    if (!project || !category || !coauthor) return;
    const resolved = buildResearchProjectModels(
      {
        categories: [category],
        coauthors: [coauthor],
        projects: [
          {
            ...project,
            category_ids: [category.id],
            coauthor_ids: [coauthor.id],
          },
        ],
      },
      project.status,
    );
    expect(resolved[0]).toMatchObject({
      categories: [category],
      coauthors: [coauthor],
    });
    const unresolved = buildResearchProjectModels(
      {
        projects: [
          {
            ...project,
            category_ids: ["missing"],
            coauthor_ids: ["missing"],
          },
        ],
      },
      project.status,
    );
    expect(unresolved[0]).toMatchObject({ categories: [], coauthors: [] });
    const withoutRelationships = buildResearchProjectModels(
      {
        projects: [
          {
            ...project,
            category_ids: undefined,
            coauthor_ids: undefined,
          },
        ],
      },
      project.status,
    );
    expect(withoutRelationships[0]).toMatchObject({
      categories: [],
      coauthors: [],
    });
  });
});

describe("the live site's research wording", () => {
  it.each([
    [[], ""],
    [["Corbin Fox"], "Corbin Fox"],
    [
      ["Andy Naranjo", "Mahendrarajah Nimalendran"],
      "Andy Naranjo and Mahendrarajah Nimalendran",
    ],
    [
      ["Yong Jin", "Mahendrarajah Nimalendran", "Sugata Ray"],
      "Yong Jin, Mahendrarajah Nimalendran and Sugata Ray",
    ],
  ])("credits %j as %s", (names, credited) => {
    expect(joinNames(names)).toBe(credited);
  });

  it("labels a resource with its author and description when recorded", () => {
    expect(
      resourceLabel({
        name: "Overview Video",
        author: "Nick DeRobertis",
        description: "3-minute video overview of the paper",
      }),
    ).toBe(
      "Overview Video (Nick DeRobertis) | 3-minute video overview of the paper",
    );
    expect(resourceLabel({ name: "Slides" })).toBe("Slides");
  });
});
