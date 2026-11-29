import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { CoursesHero } from "./courses-hero";

test("opens the route on its blackboard photograph, fetched first", () => {
  render(<CoursesHero />);

  const banner = screen.getByRole("img", {
    name: "Fourier series equations chalked on a blackboard",
  });
  expect(banner).toHaveAttribute("loading", "eager");
  expect(banner).toHaveAttribute("fetchpriority", "high");
  expect(banner.getAttribute("src")).toMatch(/courses-banner-1920\.jpg$/);
});

test("carries the live banner's heading and copy", () => {
  render(<CoursesHero />);

  expect(
    screen.getByRole("heading", { level: 1, name: "Courses" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "I've taught hundreds of students at multiple universities. Browse my courses below.",
    ),
  ).toBeInTheDocument();
});
