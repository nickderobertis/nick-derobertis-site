import type {
  Person,
  Research,
  ResearchCategory,
  ResearchProject,
  Resource,
} from "@site/data-access-core";

export { research } from "./data";

export interface ResearchProjectModel {
  categories: ResearchCategory[];
  coauthors: Person[];
  project: ResearchProject;
}

function byId<Item extends { id: string }>(items: Item[] | undefined) {
  return new Map(items?.map((item) => [item.id, item]));
}

export function buildResearchProjectModels(
  research: Research,
  status: ResearchProject["status"],
): ResearchProjectModel[] {
  const categories = byId(research.categories);
  const coauthors = byId(research.coauthors);
  return (research.projects ?? [])
    .filter((project) => project.status === status)
    .map((project) => ({
      categories:
        project.category_ids?.flatMap((id) => {
          const category = categories.get(id);
          return category ? [category] : [];
        }) ?? [],
      coauthors:
        project.coauthor_ids?.flatMap((id) => {
          const coauthor = coauthors.get(id);
          return coauthor ? [coauthor] : [];
        }) ?? [],
      project,
    }));
}

/**
 * Names joined the way the live site credited coauthors: "A", "A and B", and
 * "A, B and C".
 */
export function joinNames(names: readonly string[]): string {
  if (names.length < 3) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * A research resource as the live site's link read: its name, then its author
 * in parentheses and its description after a bar, each only when recorded.
 */
export function resourceLabel(
  resource: Pick<Resource, "name" | "author" | "description">,
): string {
  const author = resource.author ? ` (${resource.author})` : "";
  const description = resource.description ? ` | ${resource.description}` : "";
  return `${resource.name}${author}${description}`;
}
