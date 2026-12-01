import type { SkillTreeNode } from "@site/data-access-skills";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { ChartControls } from "./chart-controls";

function node(id: string, title: string): SkillTreeNode {
  return {
    children: [],
    experience: "Proficient",
    firstUsed: null,
    hours: null,
    id,
    level: 3,
    title,
  };
}

const programming = node("programming", "Programming");
const frameworks = node("frameworks", "Frameworks");

function controls(
  centre: SkillTreeNode | null,
  handlers: Partial<{
    onExplore: (category: SkillTreeNode) => void;
    onZoomOut: () => void;
    onSpotlight: (key: string | null) => void;
  }> = {},
) {
  return (
    <ChartControls
      centre={centre}
      centreKey={centre ? centre.id : ""}
      categories={[programming, frameworks]}
      onExplore={handlers.onExplore ?? vi.fn()}
      onZoomOut={handlers.onZoomOut ?? vi.fn()}
      onSpotlight={handlers.onSpotlight ?? vi.fn()}
    />
  );
}

test("offers a button into every category the chart is drawing", () => {
  render(controls(null));

  expect(
    screen.getAllByRole("button").map((button) => button.textContent),
  ).toEqual(["Explore Programming category", "Explore Frameworks category"]);
});

test("offers the way back out once zoomed in", () => {
  render(controls(programming));

  expect(
    screen.getAllByRole("button").map((button) => button.textContent),
  ).toEqual(["Zoom out from Programming"]);
});

test("hands over the category to explore, or the request to zoom out", () => {
  const onExplore = vi.fn();
  const onZoomOut = vi.fn();
  const view = render(controls(null, { onExplore, onZoomOut }));

  fireEvent.click(
    screen.getByRole("button", { name: "Explore Frameworks category" }),
  );
  expect(onExplore).toHaveBeenCalledWith(frameworks);

  view.rerender(controls(frameworks, { onExplore, onZoomOut }));
  fireEvent.click(
    screen.getByRole("button", { name: "Zoom out from Frameworks" }),
  );
  expect(onZoomOut).toHaveBeenCalledOnce();
});

test("spotlights the segment a button names, for the focus ring and the pointer alike", () => {
  const onSpotlight = vi.fn();
  const view = render(controls(null, { onSpotlight }));
  const control = screen.getByRole("button", {
    name: "Explore Programming category",
  });

  act(() => control.focus());
  expect(onSpotlight).toHaveBeenLastCalledWith("programming");
  fireEvent.blur(control);
  expect(onSpotlight).toHaveBeenLastCalledWith(null);
  fireEvent.pointerOver(control);
  expect(onSpotlight).toHaveBeenLastCalledWith("programming");
  fireEvent.pointerOut(control);
  expect(onSpotlight).toHaveBeenLastCalledWith(null);

  view.rerender(controls(frameworks, { onSpotlight }));
  const out = screen.getByRole("button", { name: "Zoom out from Frameworks" });
  act(() => out.focus());
  expect(onSpotlight).toHaveBeenLastCalledWith("frameworks");
  fireEvent.blur(out);
  fireEvent.pointerOver(out);
  expect(onSpotlight).toHaveBeenLastCalledWith("frameworks");
  fireEvent.pointerOut(out);
  expect(onSpotlight).toHaveBeenLastCalledWith(null);
});

test("keeps keyboard focus on the button that replaces the one pressed", () => {
  const view = render(controls(null));
  const explore = screen.getByRole("button", {
    name: "Explore Frameworks category",
  });
  act(() => explore.focus());
  fireEvent.click(explore);

  view.rerender(controls(frameworks));
  expect(
    screen.getByRole("button", { name: "Zoom out from Frameworks" }),
  ).toHaveFocus();

  fireEvent.click(
    screen.getByRole("button", { name: "Zoom out from Frameworks" }),
  );
  view.rerender(controls(null));
  // Back at the top, focus returns to the category it zoomed out of.
  expect(
    screen.getByRole("button", { name: "Explore Frameworks category" }),
  ).toHaveFocus();
});

test("leaves focus alone when a pointer pressed the button", () => {
  const view = render(controls(null));
  fireEvent.click(
    screen.getByRole("button", { name: "Explore Programming category" }),
  );

  view.rerender(controls(programming));
  expect(document.body).toHaveFocus();
});
