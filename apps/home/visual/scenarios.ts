import { primitiveClasses } from "@site/design-system/classes";
import { type RemoteName, remoteContract } from "@site/e2e-harness";
import type { VisualScenario, VisualSuite } from "@site/visual-harness";
import { standardVisualScenarios } from "@site/visual-harness/scenarios";
import { homeSkeletonClass } from "../src/skeleton-class.ts";

const states: ReadonlyArray<string> = ["empty", "loading", "error"];
// Under `loading` the carousel, cards, story and contact panes render their
// own skeletons whether or not their page code has landed, Awards shows its own
// while its held data is pending, and timeline and skills render content once
// their code lands. Those two landing is the only race left, and it moved the
// shot: the timeline's min-content widens Home's one grid column past a tablet
// viewport, so the carousel skeleton was captured 768 or 788 CSS px wide from
// run to run. The loading shot therefore waits for both panes' headings, each
// named by the site contract the panes' own journeys hold them to: a heading
// that is renamed or never lands times the wait out instead of the shot being
// taken mid-race.
const contentPaneRemotes: ReadonlyArray<RemoteName> = ["timeline", "skills"];
const contentPanes = contentPaneRemotes.map(
  (name) => remoteContract(name).name,
);
const scenarios = standardVisualScenarios({
  states,
  query: (state) => `?state=${state}`,
  target: (page, state) =>
    state === "happy"
      ? page.locator("body")
      : state === "loading"
        ? page.getByRole("status", { name: "Loading featured work" })
        : page.locator(".pane-state").first(),
  // Home resolves its own page and then each pane's federated Page behind a
  // Suspense boundary of its own, so a pane that has not landed yet still
  // renders the skeleton it suspends on. Every target below names the first
  // element of a set the panes fill in as they arrive, so a shot taken before
  // they all have records whichever ones happened to win: `.pane-state`
  // first-matches a later pane while an earlier one is still suspended, and
  // `status` first-matches the host's own skeleton while the page it wraps is.
  // Waiting for the skeletons to go is what makes the shot the same however
  // the seven chunks arrive -- all of them in every state but `loading`, and
  // in `loading` the host's own and the two panes that render content, because
  // the other panes' skeletons are the subject there.
  prepare: async (page, state) => {
    await page
      .locator(
        state === "loading"
          ? `.${homeSkeletonClass}`
          : `.${primitiveClasses.Skeleton}`,
      )
      .first()
      .waitFor({ state: "detached", timeout: 30_000 });
    // A tall page's below-the-fold images are lazy, and the full-page shot
    // only sometimes scrolls them into loading before it paints -- the story
    // portrait was captured blank on one mobile run and painted on the next.
    // Loading each image now and waiting for every one to decode takes that
    // race out of the shot. A loaded image is not yet a decoded one: the
    // images decode asynchronously, and a shot taken between the two painted
    // the portrait's frame empty even after every image reported complete, so
    // each image's own decode is awaited before the shot.
    await page.evaluate(() => {
      for (const image of document.images) image.loading = "eager";
    });
    await page.waitForFunction(
      () =>
        Array.from(document.images).every(
          (image) => image.complete && image.naturalWidth > 0,
        ),
      undefined,
      { timeout: 30_000 },
    );
    await page.evaluate(() =>
      Promise.all(Array.from(document.images, (image) => image.decode())),
    );
    if (state === "loading")
      for (const name of contentPanes)
        await page
          .getByRole("heading", { name, exact: true })
          .waitFor({ state: "visible", timeout: 30_000 });
  },
});

// The shared contract captures everything but `happy` at desktop only, and each
// of the composed page's other states re-lays-out below that width: the pane
// skeletons drop from three columns to one under 48rem, and the empty and error
// panels are sized from the viewport rather than from their content. A visitor
// who previews any of those on a tablet or a phone therefore sees a layout no
// shot covers, so each state is captured at those widths too.
const narrowScenarios: VisualScenario[] = scenarios
  .filter((scenario) => scenario.state !== "happy")
  .map((scenario) => ({ ...scenario, viewports: ["tablet", "mobile"] }));

export const suite: VisualSuite = {
  project: "home",
  hostPath: "",
  scenarios: [...scenarios, ...narrowScenarios],
};
