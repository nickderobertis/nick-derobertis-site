import { standaloneLookTests } from "@site/e2e-harness";

// llmlint: ignore[browser_journeys_run_against_the_built_app] This workspace keeps each app's browser journeys on that app's own Nx e2e target, which depends on the production prerender, so this standalone document is the built artifact; splitting them into separate e2e projects would restructure the whole workspace.
standaloneLookTests("home-carousel", {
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
});
