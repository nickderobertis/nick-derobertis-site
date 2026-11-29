import type { Course } from "@site/data-access-core";
import { validateCvDomain } from "@site/data-access-core/validators";
import type { RelatedSoftware } from "./derive-related-software";
import slice from "./related-software.json" with { type: "json" };

/**
 * The software projects courses name, as the committed slice records them:
 * `just generate-related-software` writes it from the vendored software
 * domain, so a course pane carries these few projects rather than the whole
 * domain and its logos. Its entries are software-project records, so it is
 * validated as it loads against the CV's own software_projects schema, the
 * validator every CV slice goes through.
 */
export const relatedSoftware: readonly RelatedSoftware[] = validateCvDomain(
  "software_projects",
  slice,
);

const byId = new Map(relatedSoftware.map((project) => [project.id, project]));

/** The projects one course names, in its own order; unknown ids are skipped. */
export function relatedSoftwareFor(
  course: Pick<Course, "software_project_ids">,
): RelatedSoftware[] {
  return (course.software_project_ids ?? []).flatMap((id) => {
    const project = byId.get(id);
    return project ? [project] : [];
  });
}
