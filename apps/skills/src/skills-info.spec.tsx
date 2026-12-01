import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { SkillsInfo } from "./skills-info";

const paragraphs = ["What the view shows.", "Get in touch."];

function marker() {
  return screen.getByRole("button", { name: "About this view" });
}

function tooltip() {
  return screen.queryByRole("tooltip");
}

test("describes its button with both paragraphs, whether or not they show", () => {
  render(<SkillsInfo paragraphs={paragraphs} />);

  expect(tooltip()).not.toBeInTheDocument();
  expect(marker()).toHaveAccessibleDescription(
    "What the view shows. Get in touch.",
  );
  expect(marker()).not.toHaveAttribute("title");
  expect(marker().querySelector("svg")).toHaveAttribute(
    "data-icon",
    "circle-info",
  );
});

test("opens for a pointer resting on it and closes as it leaves", () => {
  render(<SkillsInfo paragraphs={paragraphs} />);

  fireEvent.pointerOver(marker(), { pointerType: "mouse" });
  expect(tooltip()?.querySelectorAll("p")).toHaveLength(2);
  // A click from the same pointer keeps it open.
  fireEvent.pointerDown(marker(), { pointerType: "mouse" });
  fireEvent.click(marker());
  expect(tooltip()).toBeInTheDocument();
  fireEvent.pointerOut(marker(), { pointerType: "mouse" });
  expect(tooltip()).not.toBeInTheDocument();
});

test("opens for the keyboard's focus, and closes on Escape or as focus leaves", () => {
  render(<SkillsInfo paragraphs={paragraphs} />);

  act(() => marker().focus());
  expect(tooltip()).toHaveTextContent("What the view shows.");
  fireEvent.keyDown(marker(), { key: "Escape" });
  expect(tooltip()).not.toBeInTheDocument();
  fireEvent.keyDown(marker(), { key: "Tab" });
  fireEvent.click(marker());
  expect(tooltip()).toBeInTheDocument();
  fireEvent.blur(marker());
  expect(tooltip()).not.toBeInTheDocument();
});

test("toggles on each tap, which has no hover to open it", () => {
  render(<SkillsInfo paragraphs={paragraphs} />);

  fireEvent.pointerOver(marker(), { pointerType: "touch" });
  fireEvent.pointerDown(marker(), { pointerType: "touch" });
  act(() => marker().focus());
  fireEvent.pointerOut(marker(), { pointerType: "touch" });
  expect(tooltip()).not.toBeInTheDocument();
  fireEvent.click(marker());
  expect(tooltip()).toHaveTextContent("Get in touch.");

  fireEvent.pointerDown(marker(), { pointerType: "touch" });
  fireEvent.click(marker());
  expect(tooltip()).not.toBeInTheDocument();
});
