import { timeline } from "@site/data-access-timeline";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode, useRef } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { TimelineChart } from "./timeline-chart";
import { useLabelPlacements } from "./use-label-placements";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/**
 * jsdom lays nothing out and implements none of the APIs the chart watches its
 * layout through, so they are stood in for here; where each label really lands
 * is driven through a browser by the timeline's own journeys.
 */
function watchLayout() {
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
  let fontsLoaded: () => void = () => undefined;
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: {
      ready: new Promise<void>((resolve) => {
        fontsLoaded = resolve;
      }),
    },
  });
  return { observed, disconnected, fontsLoaded: () => fontsLoaded() };
}

function bars() {
  return screen.getAllByRole("button");
}

test("places every label once the chart is laid out, and again as it resizes", async () => {
  const layout = watchLayout();
  const { container, unmount } = render(<TimelineChart entries={timeline} />);

  // Nothing is laid out under jsdom, so every label measures nothing and fits
  // inside its bar, and each bar takes its row's next free lane.
  for (const period of bars()) {
    expect(period).toHaveAttribute("data-text", "full");
    expect(period).toHaveAttribute("data-side", "inside");
  }
  expect(bars().map((period) => period.style.top)).toContain("32px");

  await act(async () => {
    for (const resized of layout.observed) resized();
    layout.fontsLoaded();
  });
  expect(bars()[0]).toHaveAttribute("data-side", "inside");

  unmount();
  expect(layout.disconnected).toHaveLength(1);
  // A resize the observer reports after the chart has gone changes nothing:
  // it reads no layout, sets no state, and raises no error.
  const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const styles = vi.spyOn(window, "getComputedStyle");
  act(() => {
    for (const resized of layout.observed) expect(resized).not.toThrow();
  });
  expect(styles).not.toHaveBeenCalled();
  expect(errors).not.toHaveBeenCalled();
  expect(container).toBeEmptyDOMElement();
});

test("re-places the labels of whichever rows a filter leaves showing", () => {
  const layout = watchLayout();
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

/** Lays out whatever rows it is given, and writes where their labels went. */
function Probe({ children }: { children: ReactNode }) {
  const rows = useRef<HTMLDivElement>(null);
  const layout = useLabelPlacements(rows, "all");
  return (
    <>
      <div ref={rows}>{children}</div>
      <output aria-label="layout">{JSON.stringify(layout)}</output>
    </>
  );
}

test("leaves out a row or bar that names nothing, and fits no label a bar does not write", () => {
  watchLayout();
  render(
    <Probe>
      <div data-row="">
        <span data-entry="unrowed">
          <span data-label="full" />
          <span data-label="short" />
        </span>
      </div>
      <div data-row="Carbon Health Technologies">
        <span data-entry="">
          <span data-label="full" />
        </span>
        <span data-entry="unlabelled" />
      </div>
    </Probe>,
  );

  const layout = JSON.parse(
    screen.getByRole("status", { name: "layout" }).textContent ?? "",
  );
  expect(Object.keys(layout.lanes)).toEqual(["Carbon Health Technologies"]);
  expect(Object.keys(layout.placements)).toEqual(["unlabelled"]);
  // Neither label is written, so neither fits anywhere, and the last resort —
  // the short title inside the bar — is what it is given.
  expect(layout.placements.unlabelled).toMatchObject({
    text: "short",
    side: "inside",
  });
});
