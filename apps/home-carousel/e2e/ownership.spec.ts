import { remoteOwnershipTests } from "@site/e2e-harness";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design, as CLAUDE.md's Journeys section records: `home-carousel:e2e` depends on
// the production prerender, and scripts/serve/serve-e2e.mjs serves those built
// bytes, so every journey here drives the bundle a visitor receives rather than
// a dev server. Splitting them into a separate e2e project would restructure
// the whole workspace.

// The standalone skeleton is on screen only between the skeleton's chunk and
// the page's, about one server latency, which an assertion's polling can miss;
// holding the page code keeps that boundary open for the whole journey.
remoteOwnershipTests("home-carousel", { holdStandalonePageCode: true });
