import type { ResearchProjectModel } from "@site/data-access-research";
import { ResearchProjectPane } from "./research-project-pane";

/**
 * One status's projects. The live site alternated its project panes between a
 * light and a dark band down the whole page, so each section is told how many
 * panes came before it and carries the alternation on.
 */
export function ProjectSection({
  heading,
  id,
  projects,
  before = 0,
}: {
  heading: string;
  id: string;
  projects: ResearchProjectModel[];
  before?: number;
}) {
  return (
    <section
      className="research-section"
      aria-labelledby={`${id}-heading`}
      id={id}
    >
      <h2 className="research-section-heading" id={`${id}-heading`}>
        {heading}
      </h2>
      {projects.map(({ categories, coauthors, project }, index) => (
        <ResearchProjectPane
          categories={categories}
          coauthors={coauthors}
          dark={(before + index) % 2 === 1}
          key={project.id}
          project={project}
        />
      ))}
    </section>
  );
}
