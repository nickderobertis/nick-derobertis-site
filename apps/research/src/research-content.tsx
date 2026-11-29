import type { Research } from "@site/data-access-core";
import {
  buildResearchProjectModels,
  research as committedResearch,
} from "@site/data-access-research";
import { ProjectSection } from "./project-section";
import { ResearchState } from "./research-state";

/**
 * The working papers and works in progress. They are the route's data, so
 * they arrive in their own chunk with the CV slice; a host passes the research
 * it already resolved, and the standalone remote reads the committed slice.
 */
export default function ResearchContent({
  research = committedResearch,
}: {
  research?: Research;
}) {
  if (!research.projects?.length) return <ResearchState state="empty" />;
  const workingPapers = buildResearchProjectModels(research, "working_paper");
  return (
    <>
      <ProjectSection
        heading="Working Papers"
        id="working-papers"
        projects={workingPapers}
      />
      <ProjectSection
        heading="Works in Progress"
        id="works-in-progress"
        projects={buildResearchProjectModels(research, "work_in_progress")}
        before={workingPapers.length}
      />
    </>
  );
}
