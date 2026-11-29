import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { BioHero } from "./bio-hero";

test("opens the route on the story cover, fetched first", () => {
  render(<BioHero />);

  const cover = screen.getByRole("img", {
    name: "A mosaic of brightly coloured triangles",
  });
  expect(cover).toHaveAttribute("loading", "eager");
  expect(cover).toHaveAttribute("fetchpriority", "high");
  expect(cover.getAttribute("src")).toMatch(/story-cover-1920\.png$/);
});

test("titles the biography over the cover", () => {
  render(<BioHero />);

  expect(
    screen.getByRole("heading", { level: 1, name: "Optimizing Life" }),
  ).toHaveAttribute("id", "bio-heading");
});
