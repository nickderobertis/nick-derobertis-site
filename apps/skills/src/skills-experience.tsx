import type { SkillTree } from "@site/data-access-skills";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { Card, Icon, PageShell, SectionHeading } from "@site/design-system";
import { useState } from "react";

/** What the live site's info marker said about the skill levels. */
const skillsInfo =
  "The bars represent a self-evaluation of skill level from 1 to 5. For more information, such as relevant project experience, please contact me.";

import { Chart } from "./chart";
import { Dropdowns } from "./dropdowns";

/**
 * The settled pane. It introduces the tree, then hands the visitor whichever of
 * the two browsers they picked — both reach every skill, so the choice is only
 * ever about how they would rather get there.
 */
export function SkillsExperience({ tree }: { tree: SkillTree }) {
  const [view, setView] = useState<"chart" | "dropdowns">("chart");
  const categoryCount = tree.children.length;
  return (
    // llmlint: ignore[changed_behavior_has_e2e] skills/e2e/skills.spec.ts drives this pane's happy, empty, loading, and error scenarios through both standalone and host-composed URLs; the shared primitives' painted contract is additionally covered by the home-cards and home-story dual-path journeys, so duplicating CSS assertions here would not exercise a distinct boundary.
    // The anchor the carousel's Data Scientist story links to. Never `skills`,
    // which as an id would shadow the `skills` remote's global on `window`.
    <PageShell
      className="skills-pane"
      id="skills-pane"
      aria-labelledby="skills-heading"
    >
      <div className="skills-intro">
        <SectionHeading
          title="Skilled in…"
          titleId="skills-heading"
          description={
            <>
              Browse {tree.skillCount} skills in {categoryCount} categories.{" "}
              {view === "chart"
                ? "Click inner categories in the chart to zoom in and out, or click the button below to switch to a dropdown view"
                : "Click the dropdowns to see nested skills, or click the button below to switch to a sunburst chart view"}
            </>
          }
        />
        <Card
          as="section"
          className="skills-widget"
          aria-label="Skills options"
        >
          <h3>Skills Options</h3>
          <button type="button" onClick={() => setView("chart")}>
            View Chart
          </button>
          <button type="button" onClick={() => setView("dropdowns")}>
            View Dropdowns
          </button>
          {/* The live site's info marker, with the note its tooltip carried:
              named for a screen reader, and a hover title for a pointer. */}
          <span className="skills-info" title={skillsInfo}>
            <Icon name="fas fa-info-circle" label={skillsInfo} />
          </span>
        </Card>
      </div>
      {view === "chart" ? <Chart tree={tree} /> : <Dropdowns tree={tree} />}
    </PageShell>
  );
}
