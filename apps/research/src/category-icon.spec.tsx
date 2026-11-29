import { research } from "@site/data-access-research";
import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { CategoryIcon } from "./category-icon";
import { categoryMarks } from "./logos";

describe("a research category's icon", () => {
  test("draws a category's original mark from its derivative, hidden beside its name", () => {
    const { container } = render(
      <CategoryIcon category={{ id: "options", logo_svg_text: "<svg/>" }} />,
    );
    const mark = container.querySelector(".category-mark");
    expect(mark).toHaveAttribute("aria-hidden", "true");
    expect(mark).toHaveAttribute("data-mark", "options");
    expect(mark?.getAttribute("style")).toContain(
      categoryMarks["cv:options:logo_svg_text"]?.src,
    );
    expect(container.querySelector("svg")).toBeNull();
  });

  test("draws its Font Awesome glyph when it carries no original mark", () => {
    const { container } = render(
      <CategoryIcon
        category={{ id: "liquidity", logo_fa_icon_class_str: "fas fa-tint" }}
      />,
    );
    expect(container.querySelector("svg")).toHaveAttribute(
      "data-icon",
      "droplet",
    );
  });

  test("draws nothing for a class the glyph table lacks or a mark with no derivative", () => {
    for (const category of [
      { id: "fixture", logo_fa_icon_class_str: "fas fa-rocket" },
      { id: "fixture", logo_svg_text: "<svg/>" },
      { id: "fixture" },
    ]) {
      const { container, unmount } = render(
        <CategoryIcon category={category} />,
      );
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });

  test("covers every category in the vendored data", () => {
    for (const category of research.categories ?? []) {
      const { container, unmount } = render(
        <CategoryIcon category={category} />,
      );
      expect(container, category.id).not.toBeEmptyDOMElement();
      unmount();
    }
  });
});
