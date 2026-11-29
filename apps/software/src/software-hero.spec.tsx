import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { SoftwareHero } from "./software-hero";

test("opens the route on its banner photograph, fetched first", () => {
  render(<SoftwareHero />);

  const banner = screen.getByRole("img", {
    name: "A laptop showing code on a desk beside a stack of books",
  });
  expect(banner).toHaveAttribute("loading", "eager");
  expect(banner).toHaveAttribute("fetchpriority", "high");
  expect(banner.getAttribute("src")).toMatch(/software-banner-1920\.jpg$/);
});

test("carries the live banner's heading, copy and GitHub link", () => {
  render(<SoftwareHero />);

  expect(
    screen.getByRole("heading", { level: 1, name: "Open-Source Software" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/avid developer of open-source software/),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "View on Github" })).toHaveAttribute(
    "href",
    "https://github.com/nickderobertis",
  );
});
