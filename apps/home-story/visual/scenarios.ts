import type { VisualScenario, VisualSuite } from "@site/visual-harness";
import { standardVisualScenarios } from "@site/visual-harness/scenarios";

const states: ReadonlyArray<string> = ["empty", "loading", "error"];
const scenarios = standardVisualScenarios({
  states,
  query: (state) => `?state=${state}`,
  target: (page, state) =>
    state === "happy"
      ? page.getByRole("region", { name: "Who am I?" })
      : state === "loading"
        ? page
            .getByRole("status", { name: "Loading story", exact: true })
            .first()
        : page.locator(".pane-state").first(),
  // The portrait is lazy and decodes asynchronously, so a shot can paint its
  // frame before its pixels: inside Home, where the pane sits below the fold,
  // the host-composed capture changed from run to run with the portrait
  // otherwise the same. Loading it now and awaiting its decode takes that race
  // out of the shot.
  prepare: async (page, state) => {
    if (state !== "happy") return;
    const portrait = page
      .getByRole("region", { name: "Who am I?" })
      .getByRole("img");
    await portrait.evaluate(async (image: HTMLImageElement) => {
      image.loading = "eager";
      await image.decode();
    });
  },
});

// The shared contract captures everything but `happy` at desktop only, and each
// of this pane's other states re-lays-out below that width: the loading
// skeleton drops its portrait and copy from two columns to one under 48rem, and
// the empty and error panels are sized from the viewport rather than from their
// content. A visitor who previews any of those on a tablet or a phone therefore
// sees a layout no shot covers, so each state is captured at those widths too.
const narrowScenarios: VisualScenario[] = scenarios
  .filter((scenario) => scenario.state !== "happy")
  .map((scenario) => ({ ...scenario, viewports: ["tablet", "mobile"] }));

export const suite: VisualSuite = {
  project: "home-story",
  hostPath: "",
  scenarios: [...scenarios, ...narrowScenarios],
};
