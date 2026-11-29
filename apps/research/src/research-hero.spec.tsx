import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { ResearchHero } from "./research-hero";

test("opens the route on its library photograph, fetched first", () => {
  render(<ResearchHero />);

  const banner = screen.getByRole("img", {
    name: "Shelves of books in a library",
  });
  expect(banner).toHaveAttribute("loading", "eager");
  expect(banner).toHaveAttribute("fetchpriority", "high");
  expect(banner.getAttribute("src")).toMatch(/research-banner-1920\.jpg$/);
});

test("carries the live banner's heading and copy", () => {
  render(<ResearchHero />);

  expect(
    screen.getByRole("heading", { level: 1, name: "Research Works" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      /received a Ph\.D\. in Finance from the University of Florida/,
    ),
  ).toBeInTheDocument();
});
