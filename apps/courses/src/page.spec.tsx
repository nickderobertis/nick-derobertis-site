import { courses } from "@site/data-access-courses";
import { act, render, screen, within } from "@testing-library/react";
import { prerender } from "react-dom/static";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import CoursesPage from "./page";

function pageHeading() {
  return screen.getByRole("heading", { level: 1, name: "Courses" });
}

/** Renders the page and lets its courses chunk settle, as a visitor's does. */
async function renderPage(element: Parameters<typeof render>[0]) {
  await act(async () => {
    render(element);
    await import("./course-collection");
  });
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  vi.useRealTimers();
});

test("shows the whole catalogue under its banner a visitor arrives for", async () => {
  await renderPage(<CoursesPage />);

  expect(pageHeading()).toBeInTheDocument();
  expect(
    within(screen.getByRole("region", { name: "Course list" })).getAllByRole(
      "heading",
      { level: 2 },
    ),
  ).toHaveLength(courses.length);
});

test("keeps its banner while the loading frame settles onto the courses", async () => {
  vi.useFakeTimers();

  render(<CoursesPage initialView="loading" />);

  expect(pageHeading()).toBeInTheDocument();
  expect(
    screen.getByRole("status", { name: "Loading courses" }),
  ).toHaveAttribute("aria-busy", "true");
  expect(
    screen.queryByRole("region", { name: "Course list" }),
  ).not.toBeInTheDocument();
  await act(async () => {
    vi.advanceTimersByTime(1_500);
  });
  vi.useRealTimers();
  expect(
    await screen.findByRole("region", { name: "Course list" }),
  ).toBeInTheDocument();
});

test("reports a catalogue with nothing in it as a status", () => {
  render(<CoursesPage initialView="empty" />);

  expect(
    within(screen.getByRole("status")).getByRole("heading", {
      name: "No courses to show",
    }),
  ).toBeInTheDocument();
  expect(pageHeading()).toBeInTheDocument();
});

test("reports an unavailable catalogue as an alert", () => {
  render(<CoursesPage initialView="error" />);

  expect(
    within(screen.getByRole("alert")).getByRole("heading", {
      name: "Courses are unavailable",
    }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("region", { name: "Course list" }),
  ).not.toBeInTheDocument();
});

test("shows the courses a host resolved rather than reading the CV again", async () => {
  await renderPage(<CoursesPage courses={courses.slice(0, 1)} />);

  expect(
    within(screen.getByRole("region", { name: "Course list" })).getAllByRole(
      "heading",
      { level: 2 },
    ),
  ).toHaveLength(1);
});

test("prerenders the whole catalogue into the fragment the build publishes", async () => {
  // The build prerenders every remote's fragment with each resolved Suspense
  // boundary inline (libs/build-config/src/remote-fragment-entry.tsx), so a
  // visitor without JavaScript reads the courses rather than their skeleton.
  const { prelude } = await prerender(<CoursesPage />, {
    progressiveChunkSize: Number.POSITIVE_INFINITY,
  });
  const html = await new Response(prelude).text();

  document.body.innerHTML = html;
  expect(pageHeading()).toBeInTheDocument();
  expect(
    within(screen.getByRole("region", { name: "Course list" })).getAllByRole(
      "heading",
      { level: 2 },
    ),
  ).toHaveLength(courses.length);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
