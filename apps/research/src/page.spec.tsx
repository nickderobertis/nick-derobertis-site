import type { ResearchStatus } from "@site/data-access-core";
import { research } from "@site/data-access-research";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { prerender } from "react-dom/static";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import ResearchPage from "./page";

const sectionStatuses: ResearchStatus[] = ["working_paper", "work_in_progress"];
const publishedCounts = sectionStatuses.map(
  (status) =>
    (research.projects ?? []).filter((project) => project.status === status)
      .length,
);

/** How many papers each of the route's two sections is showing. */
function projectCountsBySection() {
  return ["Working Papers", "Works in Progress"].map(
    (heading) =>
      within(screen.getByRole("region", { name: heading })).queryAllByRole(
        "article",
      ).length,
  );
}

function pageHeading() {
  return screen.getByRole("heading", { level: 1, name: "Research Works" });
}

/** Renders the page and lets its projects chunk settle, as a visitor's does. */
async function renderPage(element: Parameters<typeof render>[0]) {
  await act(async () => {
    render(element);
    await import("./research-content");
  });
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  vi.useRealTimers();
});

test("shows the whole portfolio under its banner a visitor arrives for", async () => {
  await renderPage(<ResearchPage />);

  expect(pageHeading()).toBeInTheDocument();
  expect(projectCountsBySection()).toEqual(publishedCounts);
  expect(publishedCounts).toEqual([4, 5]);
});

test("keeps its banner while the loading frame settles onto the portfolio", async () => {
  vi.useFakeTimers();

  render(<ResearchPage initialState={{ name: "loading" }} />);

  expect(pageHeading()).toBeInTheDocument();
  expect(
    screen.getByRole("status", { name: "Loading research" }),
  ).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
  await act(async () => {
    vi.advanceTimersByTime(1_500);
  });
  vi.useRealTimers();
  expect(
    await screen.findByRole("region", { name: "Working Papers" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("status", { name: "Loading research" }),
  ).not.toBeInTheDocument();
});

test("reports a CV with no research projects as an empty collection", async () => {
  await renderPage(
    <ResearchPage initialState={{ name: "ready", value: { projects: [] } }} />,
  );

  expect(
    screen.getByRole("heading", { name: "No research projects yet" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
});

test("reports research that could not be loaded under its banner", () => {
  render(<ResearchPage initialState={{ name: "error" }} />);

  expect(pageHeading()).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { name: "Research is unavailable" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
});

test("shows the research a host resolved rather than reading the CV again", async () => {
  const first = research.projects?.[0];
  if (!first) throw new Error("the committed slice lists no research");

  await renderPage(
    <ResearchPage
      initialState={{
        name: "ready",
        value: { ...research, projects: [first] },
      }}
    />,
  );

  expect(
    screen.getByRole("article", { name: first.title }),
  ).toBeInTheDocument();
  expect(projectCountsBySection()).toEqual([1, 0]);
});

test("prerenders the whole portfolio into the fragment the build publishes", async () => {
  // The build prerenders every remote's fragment with each resolved Suspense
  // boundary inline (libs/build-config/src/remote-fragment-entry.tsx), so a
  // visitor without JavaScript reads the projects rather than their skeleton.
  const { prelude } = await prerender(<ResearchPage />, {
    progressiveChunkSize: Number.POSITIVE_INFINITY,
  });
  const html = await new Response(prelude).text();

  document.body.innerHTML = html;
  expect(pageHeading()).toBeInTheDocument();
  expect(projectCountsBySection()).toEqual(publishedCounts);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

test("holds a busy skeleton until the projects' chunk arrives, then replaces it", async () => {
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
      screen.getByRole("status", { name: "Loading research" }),
    ).toHaveAttribute("aria-busy", "true");
    await waitFor(() =>
      expect(
        screen.getByRole("region", { name: "Working Papers" }),
      ).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("status", { name: "Loading research" }),
    ).not.toBeInTheDocument();
  } finally {
    root.unmount();
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", actEnvironment);
  }
});

test("renders a warmed chunk's content in its first frame, with no skeleton", async () => {
  // React's use() returns a promise's value without suspending only when the
  // promise carries the status and value fields settledImport records, so a
  // first frame with the projects and no skeleton is React reading those fields.
  vi.resetModules();
  const { default: FreshPage } = await import("./page");
  await import("./research-content");
  await new Promise((resolve) => setTimeout(resolve, 0));
  const actEnvironment = Reflect.get(globalThis, "IS_REACT_ACT_ENVIRONMENT");
  Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", false);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    flushSync(() => root.render(<FreshPage />));

    expect(
      screen.getByRole("region", { name: "Working Papers" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("status", { name: "Loading research" }),
    ).not.toBeInTheDocument();
  } finally {
    root.unmount();
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", actEnvironment);
  }
});
