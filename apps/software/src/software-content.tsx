import type { SoftwareProject } from "@site/data-access-core";
import { softwareProjects } from "@site/data-access-software";
import { ProjectCard } from "./project-card";
import { SoftwareState } from "./software-state";

/**
 * The project grid. It is the route's data, so it arrives in its own chunk
 * with the CV slice and the card logos it draws on; a host passes the projects
 * it already resolved, and the standalone remote reads the committed slice.
 */
export default function SoftwareContent({
  projects = softwareProjects,
}: {
  projects?: readonly SoftwareProject[];
}) {
  if (projects.length === 0) return <SoftwareState state="empty" />;
  return (
    <section className="software-grid" aria-label="Software projects">
      {projects.map((project) => (
        <ProjectCard key={project.id} project={project} />
      ))}
    </section>
  );
}
