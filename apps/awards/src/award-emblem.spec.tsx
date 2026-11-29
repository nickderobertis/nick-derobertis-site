import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { AwardEmblem } from "./award-emblem";

const hiddenSubtree = "[aria-hidden='true'], [aria-hidden='true'] *";

test("wreathes the award's mark in the live site's laurel", () => {
  render(<AwardEmblem icon="gmat" />);

  const wreath = screen.getByRole("img", { name: "Laurel wreath" });
  expect(wreath.getAttribute("src")).toMatch(/laurel/);
  expect(
    wreath.closest(".award-emblem")?.querySelector("svg.award-mark"),
  ).not.toBeNull();
});

test("keeps its lettering out of what a screen reader reads on the card", () => {
  render(
    <article aria-labelledby="gmat-title">
      <AwardEmblem icon="gmat" />
      <h3 id="gmat-title">Graduate Management Admission Test (GMAT)</h3>
    </article>,
  );

  expect(
    screen.getByRole("article", {
      name: "Graduate Management Admission Test (GMAT)",
    }),
  ).toBeInTheDocument();
  // The mark spells "G MAT"; announced beside the heading it would read as a
  // second, garbled title, so nothing inside it may reach the visitor.
  expect(
    screen.queryByText("MAT", { ignore: hiddenSubtree }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByText("MAT", { ignore: "script, style" }),
  ).toBeInTheDocument();
});
