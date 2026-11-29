import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import Biography from "./biography";

test("lays the story out under its three chapter headings", () => {
  render(<Biography />);

  expect(
    screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent),
  ).toEqual(["Early Days", "Philosophy", "Day to Day"]);
  // Each chapter names the region it heads, so a reader can jump between them.
  expect(
    screen
      .getAllByRole("region")
      .map((region) => region.getAttribute("aria-labelledby")),
  ).toEqual(["early-days", "philosophy", "day-to-day"]);
});

test("tells the story a visitor came to read", () => {
  render(<Biography />);

  expect(screen.getByText(/born and raised in Virginia/)).toBeInTheDocument();
  expect(
    screen.getByText(
      /research studies were consistently open and reproducible/,
    ),
  ).toBeInTheDocument();
  expect(screen.getByText(/traveling around the U\.S\./)).toBeInTheDocument();
});

test("sends a reader to the open-source work the story credits", () => {
  render(<Biography />);

  expect(
    screen.getByRole("link", { name: "many of these tools" }),
  ).toHaveAttribute("href", "https://github.com/nickderobertis");
});

test("announces the philosophy sub-headings without their decorative glyphs", () => {
  render(<Biography />);

  // Every one of these carries the live site's icon, so an accessible name
  // that still reads cleanly is what proves the icons stayed out of the
  // accessibility tree.
  const marked = [
    ...screen.getAllByRole("heading", { level: 3 }),
    ...screen.getAllByRole("heading", { level: 4 }),
  ];
  expect(
    marked.map((heading) => heading.querySelector("svg")?.dataset.icon),
  ).toEqual(["lightbulb", "recycle", "circle-exclamation", "circle-check"]);
  for (const heading of marked)
    expect(heading.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  // The live site's warning triangle is the one glyph no view may draw.
  expect(
    document.querySelector('[data-icon="triangle-exclamation"]'),
  ).toBeNull();
  expect(
    screen.getByRole("heading", {
      level: 3,
      name: "Continuous Learning, Innovation, and Open Collaboration",
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { level: 4, name: "The Problem" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { level: 4, name: "The Solution" }),
  ).toBeInTheDocument();
});
