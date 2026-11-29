import type { Course, SoftwareProject } from "@site/data-access-core";

/**
 * What a course pane shows of one software project it names: the fields the
 * live site's related-software cards printed, and nothing else — no logo,
 * since a logo is the software remote's own derivative.
 */
export type RelatedSoftware = Pick<
  SoftwareProject,
  | "id"
  | "name"
  | "display_name"
  | "package_name"
  | "description"
  | "repository_url"
  | "docs_url"
>;

/** The fields a pane shows beyond the project's id and name. */
const shownFields: ReadonlyArray<
  Exclude<keyof RelatedSoftware, "id" | "name">
> = [
  "display_name",
  "package_name",
  "description",
  "repository_url",
  "docs_url",
];

/**
 * The software projects any course names, in the order courses first name
 * them, cut down to the fields a course pane shows. A name no project in the
 * software domain answers to is left out rather than invented.
 */
export function deriveRelatedSoftware(
  courses: ReadonlyArray<Pick<Course, "software_project_ids">>,
  projects: ReadonlyArray<SoftwareProject>,
): RelatedSoftware[] {
  const byId = new Map(projects.map((project) => [project.id, project]));
  const named = [
    ...new Set(courses.flatMap((course) => course.software_project_ids ?? [])),
  ];
  return named.flatMap((id) => {
    const project = byId.get(id);
    if (!project) return [];
    const related: RelatedSoftware = { id: project.id, name: project.name };
    for (const field of shownFields) {
      const value = project[field];
      if (value) related[field] = value;
    }
    return [related];
  });
}
