import { softwareProjects } from "@site/data-access-software";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { prerender } from "react-dom/static";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import SoftwarePage from "./page";

function pageHeading() {
  return screen.getByRole("heading", {
    level: 1,
    name: "Open-Source Software",
  });
}

/** Renders the page and lets its projects chunk settle, as a visitor's does. */
async function renderPage(element: Parameters<typeof render>[0]) {
  await act(async () => {
    render(element);
    await import("./software-content");
  });
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  vi.useRealTimers();
});

test("shows the whole portfolio under its banner a visitor arrives for", async () => {
  await renderPage(<SoftwarePage />);

  expect(pageHeading()).toBeInTheDocument();
  const grid = await screen.findByRole("region", { name: "Software projects" });
  expect(within(grid).getAllByRole("article")).toHaveLength(
    softwareProjects.length,
  );
  expect(
    screen.getByRole("article", { name: "Open-Source Software" }),
  ).toBeInTheDocument();
});

test("keeps its banner while the loading frame settles onto the projects", async () => {
  vi.useFakeTimers();

  render(<SoftwarePage initialView="loading" />);

  expect(pageHeading()).toBeInTheDocument();
  expect(
    screen.getByRole("status", { name: "Loading software" }),
  ).toHaveAttribute("aria-busy", "true");
  expect(
    screen.queryByRole("region", { name: "Software projects" }),
  ).not.toBeInTheDocument();
  await act(async () => {
    vi.advanceTimersByTime(1_500);
  });
  vi.useRealTimers();
  expect(
    await screen.findByRole("region", { name: "Software projects" }),
  ).toBeInTheDocument();
});

test("reports a portfolio with nothing in it as a status", () => {
  render(<SoftwarePage initialView="empty" />);

  const panel = screen.getByRole("status");
  expect(
    within(panel).getByRole("heading", {
      name: "No software projects to show",
    }),
  ).toBeInTheDocument();
  expect(
    within(panel).getByText("New open-source work will appear here."),
  ).toBeInTheDocument();
  expect(pageHeading()).toBeInTheDocument();
});

test("reports an unavailable portfolio as an alert", () => {
  render(<SoftwarePage initialView="error" />);

  const panel = screen.getByRole("alert");
  expect(
    within(panel).getByRole("heading", {
      name: "Software projects are unavailable",
    }),
  ).toBeInTheDocument();
  expect(
    within(panel).getByText("Please try again later."),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("region", { name: "Software projects" }),
  ).not.toBeInTheDocument();
});

test("shows the projects a host resolved rather than reading the CV again", async () => {
  await renderPage(<SoftwarePage projects={softwareProjects.slice(0, 3)} />);

  const grid = await screen.findByRole("region", { name: "Software projects" });
  expect(within(grid).getAllByRole("article")).toHaveLength(3);
});

test("prerenders the whole portfolio into the fragment the build publishes", async () => {
  // The build prerenders every remote's fragment with each resolved Suspense
  // boundary inline (libs/build-config/src/remote-fragment-entry.tsx), so a
  // visitor without JavaScript reads the projects rather than their skeleton.
  const { prelude } = await prerender(<SoftwarePage />, {
    progressiveChunkSize: Number.POSITIVE_INFINITY,
  });
  const html = await new Response(prelude).text();

  // The build writes this markup straight into the published fragment, so parse
  // it the way a browser does before asking what a visitor without JavaScript
  // is left with.
  document.body.innerHTML = html;
  expect(pageHeading()).toBeInTheDocument();
  expect(
    within(
      screen.getByRole("region", { name: "Software projects" }),
    ).getAllByRole("article"),
  ).toHaveLength(softwareProjects.length);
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
      screen.getByRole("status", { name: "Loading software" }),
    ).toHaveAttribute("aria-busy", "true");
    await waitFor(() =>
      expect(
        screen.getByRole("region", { name: "Software projects" }),
      ).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("status", { name: "Loading software" }),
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
  await import("./software-content");
  await new Promise((resolve) => setTimeout(resolve, 0));
  const actEnvironment = Reflect.get(globalThis, "IS_REACT_ACT_ENVIRONMENT");
  Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", false);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    flushSync(() => root.render(<FreshPage />));

    expect(
      screen.getByRole("region", { name: "Software projects" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("status", { name: "Loading software" }),
    ).not.toBeInTheDocument();
  } finally {
    root.unmount();
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", actEnvironment);
  }
});
