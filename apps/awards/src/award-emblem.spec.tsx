import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { AwardEmblem } from "./award-emblem";
import { awardMarks } from "./logos";

const gmatSource =
  "cv:graduate-management-admission-test-gmat-score:logo_svg_text";

test("wreathes the award's own mark, from its derivative, in the live site's laurel", () => {
  render(<AwardEmblem awardTitle="GMAT" logoSource={gmatSource} />);

  const wreath = screen.getByRole("img", { name: "Laurel wreath" });
  expect(wreath.getAttribute("src")).toMatch(/laurel/);
  const logo = screen.getByRole("img", { name: "GMAT logo" });
  // Drawn as a mask of this remote's derivative, in the card's text colour.
  expect(logo.getAttribute("style")).toContain(
    `url("${awardMarks[gmatSource]?.src}")`,
  );
  expect(logo).toHaveClass("award-logo");
  expect(logo.closest(".award-emblem")).toBe(wreath.closest(".award-emblem"));
  expect(document.querySelector("svg")).toBeNull();
});

test("draws the award's Font Awesome glyph beside the mark when the CV names one", () => {
  const { container } = render(
    <AwardEmblem
      awardTitle="Both"
      iconClass="fas fa-pencil-alt"
      logoSource={gmatSource}
    />,
  );

  const glyph = container.querySelector(".award-emblem svg");
  expect(glyph).toHaveAttribute("data-icon", "pencil");
  expect(glyph).toHaveAttribute("aria-hidden", "true");
  expect(screen.getByRole("img", { name: "Both logo" })).toBeInTheDocument();
});

test("shows the laurel alone for an award the CV gives no mark, or one it cannot draw", () => {
  const { container } = render(
    <AwardEmblem
      awardTitle="Plain"
      iconClass="fas fa-rocket"
      logoSource="cv:unknown:logo_svg_text"
    />,
  );

  expect(screen.getAllByRole("img")).toHaveLength(1);
  expect(container.querySelector("svg")).toBeNull();
});
