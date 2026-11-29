import type { SoftwareProject } from "@site/data-access-core";
import {
  softwareProjectBadges,
  softwareProjectLogoSource,
} from "@site/data-access-software";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; these primitives still must be static component dependencies.
import { Card, ResponsiveImage } from "@site/design-system";
import { softwareLogos } from "./logos";

/**
 * One project as the live site's card showed it: its logo, the package it
 * ships as, its name, what it does, where its code and documentation live,
 * and its release, commit and size badges.
 */
export function ProjectCard({ project }: { project: SoftwareProject }) {
  const title = project.display_name ?? project.name;
  const source = softwareProjectLogoSource(project);
  const logo = source === undefined ? undefined : softwareLogos[source];
  const badges = softwareProjectBadges(project);
  const titleId = `software-${project.id}`;
  return (
    <Card className="software-card" aria-labelledby={titleId}>
      <div className="software-card-heading">
        {logo ? (
          <ResponsiveImage
            className="software-logo"
            image={logo}
            alt={`${title} logo`}
            sizes="3rem"
          />
        ) : (
          <span className="software-logo-fallback" aria-hidden="true">
            {"</>"}
          </span>
        )}
        <div>
          <p className="software-package">
            {project.package_name ?? project.name}
          </p>
          <h2 id={titleId}>{title}</h2>
        </div>
      </div>
      {project.description ? (
        <p className="software-description">{project.description}</p>
      ) : null}
      {project.repository_url || project.docs_url ? (
        <div className="software-links">
          {project.repository_url ? (
            <a href={project.repository_url}>Github</a>
          ) : null}
          {project.docs_url ? <a href={project.docs_url}>Docs</a> : null}
        </div>
      ) : null}
      {badges.length ? (
        <ul className="software-badges" aria-label="Project facts">
          {badges.map((badge) => (
            <li key={badge}>{badge}</li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
