import { remoteOwnershipTests } from "@site/e2e-harness";

// The standalone skeleton is on screen only between the skeleton's chunk and
// the page's, about one server latency, which an assertion's polling can miss;
// holding the page code keeps that boundary open for the whole journey.
remoteOwnershipTests("home-carousel", { holdStandalonePageCode: true });
