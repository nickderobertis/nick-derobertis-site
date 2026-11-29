import type { RelatedSoftware } from "@site/data-access-courses";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { Card, Icon } from "@site/design-system";

/**
 * The live site's "View related software" row under a course: each project the
 * course names, with its package, name, description and where its code and
 * documentation live, each link marked with the live card's icon.
 */
export function RelatedSoftwareList({
  courseId,
  projects,
}: {
  courseId: string;
  projects: readonly RelatedSoftware[];
}) {
  const headingId = `${courseId}-software`;
  return (
    <section className="course-software" aria-labelledby={headingId}>
      <h3 id={headingId}>View related software</h3>
      <ul>
        {projects.map((project) => {
          const titleId = `${courseId}-software-${project.id}`;
          return (
            <Card
              as="li"
              className="course-software-card"
              key={project.id}
              aria-labelledby={titleId}
            >
              <p className="course-software-package">
                {project.package_name ?? project.name}
              </p>
              <h4 id={titleId}>{project.display_name ?? project.name}</h4>
              {project.description ? <p>{project.description}</p> : null}
              {project.repository_url || project.docs_url ? (
                <div className="course-software-links">
                  {project.repository_url ? (
                    <a href={project.repository_url}>
                      <Icon name="fab fa-github" />
                      Github
                    </a>
                  ) : null}
                  {project.docs_url ? (
                    <a href={project.docs_url}>
                      <Icon name="fas fa-book" />
                      Docs
                    </a>
                  ) : null}
                </div>
              ) : null}
            </Card>
          );
        })}
      </ul>
    </section>
  );
}
