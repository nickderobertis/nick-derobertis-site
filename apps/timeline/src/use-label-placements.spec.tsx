import { timeline } from "@site/data-access-timeline";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { TimelineChart } from "./timeline-chart";
import { PHONE_QUERY } from "./use-label-placements";

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * jsdom lays nothing out and implements none of the APIs the chart watches its
 * layout through, so they are stood in for here; where each label really lands
 * is driven through a browser by the timeline's own journeys.
 */
function watchLayout(phone: boolean) {
  const observed: Array<() => void> = [];
  const disconnected: Element[] = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly callback: () => void;
      target: Element | undefined;
      constructor(callback: () => void) {
        this.callback = callback;
      }
      observe(target: Element) {
        this.target = target;
        observed.push(this.callback);
      }
      disconnect() {
        if (this.target) disconnected.push(this.target);
      }
    },
  );
  const queries: string[] = [];
  vi.stubGlobal("matchMedia", (query: string) => {
    queries.push(query);
    return { matches: phone };
  });
  let fontsLoaded: () => void = () => undefined;
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: {
      ready: new Promise<void>((resolve) => {
        fontsLoaded = resolve;
      }),
    },
  });
  return { observed, disconnected, queries, fontsLoaded: () => fontsLoaded() };
}

function bars() {
  return screen.getAllByRole("button");
}

test("places every label once the chart is laid out, and again as it resizes", async () => {
  const layout = watchLayout(true);
  const { unmount } = render(<TimelineChart entries={timeline} />);

  expect(layout.queries).toContain(PHONE_QUERY);
  // Nothing is laid out under jsdom, so every label measures nothing and fits
  // inside its bar, and each bar takes its row's next free lane.
  for (const period of bars()) {
    expect(period).toHaveAttribute("data-text", "full");
    expect(period).toHaveAttribute("data-side", "inside");
  }
  expect(bars().map((period) => period.style.top)).toContain("31px");

  await act(async () => {
    for (const resized of layout.observed) resized();
    layout.fontsLoaded();
  });
  expect(bars()[0]).toHaveAttribute("data-side", "inside");

  unmount();
  expect(layout.disconnected).toHaveLength(1);
  // A resize the observer reports after the chart has gone changes nothing.
  for (const resized of layout.observed) resized();
});

test("re-places the labels of whichever rows a filter leaves showing", () => {
  const layout = watchLayout(false);
  render(<TimelineChart entries={timeline} />);

  fireEvent.click(screen.getByRole("checkbox", { name: "Employment" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Education" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Education" }));

  expect(bars()).toHaveLength(3);
  for (const period of bars())
    expect(period).toHaveAttribute("data-side", "inside");
  // A fresh observer each time the filters changed what the rows show, the one
  // before it disconnected, and none while no row was showing.
  expect(layout.observed).toHaveLength(3);
  expect(layout.disconnected).toHaveLength(2);
});
