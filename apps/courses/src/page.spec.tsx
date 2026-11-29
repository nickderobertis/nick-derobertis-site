import { courses } from "@site/data-access-courses";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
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

test("holds a busy skeleton until the courses' chunk arrives, then replaces it", async () => {
  // A fresh module graph is a visitor whose browser has not fetched the chunk
  // yet, and a plain root outside React's act environment schedules the
  // retry the way a browser does once that chunk arrives.
  vi.resetModules();
  const { default: FreshPage } = await import("./page");
  const actEnvironment = Reflect.get(globalThis, "IS_REACT_ACT_ENVIRONMENT");
  Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", false);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    // Rendered synchronously, so what is asserted next is the first frame,
    // before the chunk's import has had a turn to settle.
    flushSync(() => root.render(<FreshPage />));

    expect(
      screen.getByRole("status", { name: "Loading courses" }),
    ).toHaveAttribute("aria-busy", "true");
    await waitFor(() =>
      expect(
        screen.getByRole("region", { name: "Course list" }),
      ).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("status", { name: "Loading courses" }),
    ).not.toBeInTheDocument();
  } finally {
    root.unmount();
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", actEnvironment);
  }
});

test("renders a warmed chunk's content in its first frame, with no skeleton", async () => {
  // React's use() returns a promise's value without suspending only when the
  // promise carries the status and value fields settledImport records, so a
  // first frame with the courses and no skeleton is React reading those fields.
  vi.resetModules();
  const { default: FreshPage } = await import("./page");
  await import("./course-collection");
  await new Promise((resolve) => setTimeout(resolve, 0));
  const actEnvironment = Reflect.get(globalThis, "IS_REACT_ACT_ENVIRONMENT");
  Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", false);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    flushSync(() => root.render(<FreshPage />));

    expect(
      screen.getByRole("region", { name: "Course list" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("status", { name: "Loading courses" }),
    ).not.toBeInTheDocument();
  } finally {
    root.unmount();
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", actEnvironment);
  }
});
