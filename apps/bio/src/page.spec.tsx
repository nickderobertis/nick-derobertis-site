import { act, render, screen, waitFor, within } from "@testing-library/react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { prerender } from "react-dom/static";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import BioPage from "./page";

function pageHeading() {
  return screen.getByRole("heading", { level: 1, name: "Optimizing Life" });
}

/** Renders the page and lets its biography chunk settle, as a visitor's does. */
async function renderPage(element: Parameters<typeof render>[0]) {
  await act(async () => {
    render(element);
    await import("./biography");
  });
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  vi.useRealTimers();
});

test("tells the story beneath its cover when a visitor arrives at the route", async () => {
  await renderPage(<BioPage />);

  const story = screen.getByRole("article", { name: "Optimizing Life" });
  expect(
    within(story).getByRole("img", {
      name: "A mosaic of brightly coloured triangles",
    }),
  ).toHaveAttribute("loading", "eager");
  expect(
    within(story)
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent),
  ).toEqual(["Early Days", "Philosophy", "Day to Day"]);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("keeps its cover while the loading frame settles onto the story", async () => {
  vi.useFakeTimers();

  render(<BioPage initialView="loading" />);

  expect(pageHeading()).toBeInTheDocument();
  expect(
    screen.getByRole("status", { name: "Loading biography" }),
  ).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
  await act(async () => {
    vi.advanceTimersByTime(1_500);
  });
  vi.useRealTimers();
  expect(
    await screen.findByRole("heading", { name: "Early Days" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("status", { name: "Loading biography" }),
  ).not.toBeInTheDocument();
});

test("reports a biography that is not written yet as a status", () => {
  render(<BioPage initialView="empty" />);

  const panel = screen.getByRole("status");
  expect(
    within(panel).getByRole("heading", { name: "Biography coming soon" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
});

test("reports a biography that could not be displayed as an alert", () => {
  render(<BioPage initialView="error" />);

  const panel = screen.getByRole("alert");
  expect(
    within(panel).getByRole("heading", { name: "Biography unavailable" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
});

test("prerenders the whole story into the fragment the build publishes", async () => {
  // The build prerenders every remote's fragment with each resolved Suspense
  // boundary inline (libs/build-config/src/remote-fragment-entry.tsx), so a
  // visitor without JavaScript reads the story rather than its skeleton.
  const { prelude } = await prerender(<BioPage />, {
    progressiveChunkSize: Number.POSITIVE_INFINITY,
  });
  const html = await new Response(prelude).text();

  document.body.innerHTML = html;
  const story = screen.getByRole("article", { name: "Optimizing Life" });
  expect(
    within(story)
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent),
  ).toEqual(["Early Days", "Philosophy", "Day to Day"]);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

test("holds a busy skeleton until the story' chunk arrives, then replaces it", async () => {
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
      screen.getByRole("status", { name: "Loading biography" }),
    ).toHaveAttribute("aria-busy", "true");
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Early Days" }),
      ).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("status", { name: "Loading biography" }),
    ).not.toBeInTheDocument();
  } finally {
    root.unmount();
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", actEnvironment);
  }
});

test("renders a warmed chunk's content in its first frame, with no skeleton", async () => {
  // React's use() returns a promise's value without suspending only when the
  // promise carries the status and value fields settledImport records, so a
  // first frame with the story and no skeleton is React reading those fields.
  vi.resetModules();
  const { default: FreshPage } = await import("./page");
  await import("./biography");
  await new Promise((resolve) => setTimeout(resolve, 0));
  const actEnvironment = Reflect.get(globalThis, "IS_REACT_ACT_ENVIRONMENT");
  Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", false);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    flushSync(() => root.render(<FreshPage />));

    expect(
      screen.getByRole("heading", { name: "Early Days" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("status", { name: "Loading biography" }),
    ).not.toBeInTheDocument();
  } finally {
    root.unmount();
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", actEnvironment);
  }
});
