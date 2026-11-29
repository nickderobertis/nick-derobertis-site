import type {
  Person,
  ResearchCategory,
  ResearchProject,
} from "@site/data-access-core";
import { joinNames, resourceLabel } from "@site/data-access-research";
import { CategoryIcon } from "./category-icon";

/**
 * One research project as the live site's pane showed it: its title, its
 * coauthors, its abstract, the categories it falls under, and its links.
 */
export function ResearchProjectPane({
  categories,
  coauthors,
  dark,
  project,
}: {
  categories: ResearchCategory[];
  coauthors: Person[];
  dark: boolean;
  project: ResearchProject;
}) {
  const titleId = `project-${project.id}`;
  const resources = project.resources ?? [];
  return (
    <article
      className={
        dark ? "research-project research-project-dark" : "research-project"
      }
      aria-labelledby={titleId}
    >
      <div className="project-copy">
        <h3 id={titleId}>{project.title}</h3>
        {coauthors.length > 0 && (
          <p className="coauthors">
            With {joinNames(coauthors.map(({ name }) => name))}
          </p>
        )}
        {project.description && (
          <p className="project-description">{project.description.trim()}</p>
        )}
      </div>
      <div className="project-aside">
        {categories.length > 0 && (
          <ul className="project-categories" aria-label="Research categories">
            {categories.map((category) => (
              <li key={category.id}>
                <CategoryIcon category={category} />
                {category.name}
              </li>
            ))}
          </ul>
        )}
        {resources.length > 0 && (
          <div className="project-resources">
            <h4>Links</h4>
            <ul>
              {resources.map((resource) => (
                <li key={`${project.id}-${resource.name}`}>
                  {resource.url ? (
                    <a href={resource.url}>{resourceLabel(resource)}</a>
                  ) : (
                    resourceLabel(resource)
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </article>
  );
}
