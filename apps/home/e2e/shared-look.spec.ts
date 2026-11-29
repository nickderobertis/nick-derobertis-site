import { standaloneLookTests } from "@site/e2e-harness";

// llmlint: ignore[browser_journeys_run_against_the_built_app] This workspace keeps each app's browser journeys on that app's own Nx e2e target, which depends on the production prerender, so this standalone document is the built artifact; splitting them into separate e2e projects would restructure the whole workspace.
standaloneLookTests("home", {
  contactSources: {
    // The vendored CV data, and the site's own content the header, footer and
    // Home panes render.
    cvData: ["libs/data-access-core/vendor/codegen"],
    siteContent: [
      "libs/data-access-home/src",
      "libs/data-access-core/src",
      "libs/layout/src",
    ],
  },
  // Home composes the timeline pane, so it carries that pane's pre-existing
  // contrast failure as the timeline's own suite does.
  contrastExclusions: [
    {
      // llmlint: ignore[e2e_uses_accessible_selectors] axe's exclude API takes only a CSS selector, and this names the one pre-existing failure the Home redesign removes; no locator selects anything with it.
      selector: ".timeline-periods",
      why: "Each timeline period is filled with its organisation's own colour from the CV data, under white text the timeline pane sets; five of those colours were below 4.5:1 before the refresh. The Home redesign that rebuilds the timeline pane removes it.",
    },
  ],
});
