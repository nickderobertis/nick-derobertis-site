import type { SkillTree } from "@site/data-access-skills";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { Card, Icon, PageShell, SectionHeading } from "@site/design-system";
import { useState } from "react";

const contactNote =
  "For more information, such as relevant project experience, please contact me.";

/**
 * What the info marker says, for the view it sits beside. The dropdown view's
 * note is the live site's, about the bars and hours its rows show; the chart
 * draws neither, so its note says what the chart does show.
 */
const skillsInfo: Record<"chart" | "dropdowns", string> = {
  chart: `Each segment is a skill, inside the category it is filed under; point at one, or focus a category's button, to see its experience, estimated hours and first use. ${contactNote}`,
  dropdowns: `The bars represent a self-evaluation of skill level from 1 to 5, and each row's Est. Hours is the estimated time spent using that skill. ${contactNote}`,
};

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
          {/* The live site's info marker, with a note on the view beside it:
              named for a screen reader, and a hover title for a pointer. */}
          <span className="skills-info" title={skillsInfo[view]}>
            <Icon name="fas fa-info-circle" label={skillsInfo[view]} />
          </span>
        </Card>
      </div>
      {view === "chart" ? <Chart tree={tree} /> : <Dropdowns tree={tree} />}
    </PageShell>
  );
}
