import type { SkillTreeNode } from "@site/data-access-skills";
import { render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { expect, test } from "vitest";
import { must } from "./must";
import { SkillDetails } from "./skill-details";

function skill(overrides: Partial<SkillTreeNode> = {}): SkillTreeNode {
  return {
    children: [],
    experience: "High Aptitude",
    firstUsed: null,
    hours: null,
    id: "python",
    level: 5,
    title: "Python",
    ...overrides,
  };
}

function stats() {
  return screen.getByRole("complementary", { name: "Skill stats" });
}

function laidOut(element: Element, width: number, height: number) {
  Object.defineProperty(element, "offsetWidth", { value: width });
  Object.defineProperty(element, "offsetHeight", { value: height });
}

test("reads out what the CV records about the skill in hand, in its segment's colours", () => {
  const startedYearsAgo = 6;
  const chart = createRef<SVGSVGElement>();
  render(
    <div>
      <svg ref={chart} aria-hidden="true" />
      <SkillDetails
        skill={skill({
          firstUsed: `${new Date().getUTCFullYear() - startedYearsAgo}-03-01`,
          hours: 12_289.6,
        })}
        anchor={[300, 100]}
        fill="#267bb5"
        ink="#ffffff"
        chart={chart}
      />
    </div>,
  );

  const panel = stats();
  expect(within(panel).getByText("Python")).toBeInTheDocument();
  expect(
    within(panel).getByText("High Aptitude, level 5 of 5"),
  ).toBeInTheDocument();
  // Hours are an estimate carried to a fraction, so they are rounded and
  // grouped rather than shown as the raw figure the CV holds.
  expect(within(panel).getByText("Est. Hours: 12,290")).toBeInTheDocument();
  expect(
    within(panel).getByText(`First used: ${startedYearsAgo} years ago`),
  ).toBeInTheDocument();
  expect(panel.style.backgroundColor).toBe("rgb(38, 123, 181)");
  expect(panel.style.color).toBe("rgb(255, 255, 255)");
  // It announces itself as it changes, because nothing else on the pane does.
  expect(panel).toHaveAttribute("aria-live", "polite");
});

test("says a figure is unrecorded rather than reporting it as none", () => {
  render(<Placed anchor={[300, 100]} />);

  const panel = stats();
  expect(within(panel).getByText("Hours not recorded")).toBeInTheDocument();
  expect(within(panel).getByText("First use not recorded")).toBeInTheDocument();
});

/** A box at the page's top left, `width` by `height`, as layout reports one. */
function box(width: number, height: number): DOMRect {
  const edges = { x: 0, y: 0, left: 0, top: 0, width, height };
  return {
    ...edges,
    right: width,
    bottom: height,
    toJSON: () => edges,
  };
}

test("sits beside its anchor, on the side facing away from the chart's centre", () => {
  const original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    return this instanceof SVGSVGElement ? box(500, 500) : box(600, 500);
  };
  const offsetWidth = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "offsetWidth",
  );
  const offsetHeight = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "offsetHeight",
  );
  laidOut(HTMLElement.prototype, 100, 40);
  try {
    const right = render(<Placed anchor={[400, 100]} />);
    expect(stats().style.left).toBe("408px");
    expect(stats().style.top).toBe("80px");
    right.unmount();

    const left = render(<Placed anchor={[100, 300]} />);
    // Facing left it would start 8px outside the frame, so it is kept inside.
    expect(stats().style.left).toBe("0px");
    left.unmount();

    render(<Placed anchor={[300, 300]} />);
    expect(stats().style.left).toBe("308px");
  } finally {
    Element.prototype.getBoundingClientRect = original;
    Object.defineProperty(
      HTMLElement.prototype,
      "offsetWidth",
      must(offsetWidth, "the offsetWidth property"),
    );
    Object.defineProperty(
      HTMLElement.prototype,
      "offsetHeight",
      must(offsetHeight, "the offsetHeight property"),
    );
  }
});

function Placed({ anchor }: { anchor: readonly [number, number] }) {
  const chart = createRef<SVGSVGElement>();
  return (
    <div>
      <svg ref={chart} aria-hidden="true" />
      <SkillDetails
        skill={skill()}
        anchor={anchor}
        fill="#267bb5"
        ink="#ffffff"
        chart={chart}
      />
    </div>
  );
}
