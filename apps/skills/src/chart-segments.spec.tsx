import type { SkillTreeNode } from "@site/data-access-skills";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { layoutChart } from "./chart-layout";
import { ChartSegments } from "./chart-segments";
import { must } from "./must";

function node(
  id: string,
  title: string,
  children: SkillTreeNode[] = [],
): SkillTreeNode {
  return {
    children,
    experience: "Advanced",
    firstUsed: null,
    hours: null,
    id,
    level: 4,
    title,
  };
}

const python = node("python", "Python");
const programming = node("programming", "Programming", [python]);
const iot = node("iot", "IoT", [node("sensors", "Sensors")]);
const categories = [programming, iot];
const top = layoutChart(categories, []);
const zoomed = layoutChart(categories, [programming]);

function segments(
  view = top,
  handlers: Partial<{
    onActivate: () => void;
    onEscape: () => void;
    onFocusChange: (key: string | null) => void;
  }> = {},
  viewKey = "",
) {
  return (
    <>
      <p id="how">Use the arrow keys.</p>
      <ChartSegments
        segments={view}
        viewKey={viewKey}
        describedBy="how"
        onActivate={handlers.onActivate ?? vi.fn()}
        onEscape={handlers.onEscape ?? vi.fn()}
        onFocusChange={handlers.onFocusChange ?? vi.fn()}
      />
    </>
  );
}

function buttons() {
  return within(
    screen.getByRole("group", { name: "Chart segments" }),
  ).getAllByRole("button");
}

test("offers one named button per segment, as a single Tab stop described by the chart's instructions", () => {
  render(segments());

  const group = screen.getByRole("group", { name: "Chart segments" });
  expect(group).toHaveAccessibleDescription("Use the arrow keys.");
  expect(buttons().map((button) => button.getAttribute("aria-label"))).toEqual(
    top.map((item) => item.label),
  );
  expect(buttons().map((button) => button.tabIndex)).toEqual([0, -1, -1, -1]);
});

test("moves focus with the arrow keys, Home and End, wrapping at either end, and reports each segment it lands on", () => {
  const onFocusChange = vi.fn();
  render(segments(top, { onFocusChange }));
  act(() => buttons()[0]?.focus());
  expect(onFocusChange).toHaveBeenLastCalledWith("programming");

  const press = (key: string) =>
    fireEvent.keyDown(must(document.activeElement, "a focused element"), {
      key,
    });
  press("ArrowDown");
  expect(buttons()[1]).toHaveFocus();
  expect(buttons()[1]?.tabIndex).toBe(0);
  expect(onFocusChange).toHaveBeenLastCalledWith("programming/python");
  press("ArrowRight");
  press("ArrowUp");
  expect(buttons()[1]).toHaveFocus();
  press("End");
  expect(buttons()[3]).toHaveFocus();
  press("ArrowRight");
  expect(buttons()[0]).toHaveFocus();
  press("ArrowLeft");
  expect(buttons()[3]).toHaveFocus();
  press("Home");
  expect(buttons()[0]).toHaveFocus();

  fireEvent.blur(must(buttons()[0], "segment button 0"));
  expect(onFocusChange).toHaveBeenLastCalledWith(null);
});

test("hands a pressed segment over, and asks to zoom out on Escape", () => {
  const onActivate = vi.fn();
  const onEscape = vi.fn();
  render(segments(zoomed, { onActivate, onEscape }, "programming"));

  fireEvent.click(must(buttons()[1], "segment button 1"));
  expect(onActivate).toHaveBeenCalledWith(zoomed[1]);
  fireEvent.keyDown(must(buttons()[0], "segment button 0"), { key: "Escape" });
  expect(onEscape).toHaveBeenCalledOnce();
  // Other keys are the browser's.
  fireEvent.keyDown(must(buttons()[0], "segment button 0"), { key: "Tab" });
  expect(onEscape).toHaveBeenCalledOnce();
});

test("follows a keyboard zoom into the new view, starting on its first segment", () => {
  const view = render(segments(top, {}, ""));
  act(() => buttons()[0]?.focus());
  fireEvent.click(must(buttons()[0], "segment button 0"));

  view.rerender(segments(zoomed, {}, "programming"));
  expect(buttons()[0]).toHaveFocus();
  expect(buttons()[0]?.tabIndex).toBe(0);

  // Escape from a zoomed view follows focus back out the same way.
  fireEvent.keyDown(must(buttons()[0], "segment button 0"), { key: "Escape" });
  view.rerender(segments(top, {}, ""));
  expect(buttons()[0]).toHaveFocus();
});

test("leaves focus alone when the view changes without the keyboard asking", () => {
  const view = render(segments(top, {}, ""));
  // A leaf has nowhere to zoom, so pressing it does not move focus later.
  fireEvent.click(must(buttons()[1], "segment button 1"));

  view.rerender(segments(zoomed, {}, "programming"));
  expect(document.body).toHaveFocus();
});
