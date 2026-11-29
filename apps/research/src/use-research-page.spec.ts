import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useResearchPage } from "./use-research-page";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

test("shows the committed research when the route asks for nothing", () => {
  const { result } = renderHook(() => useResearchPage());

  expect(result.current).toEqual({ name: "ready" });
});

test("keeps the research a host resolved", () => {
  const value = { projects: [] };

  const { result } = renderHook(() =>
    useResearchPage({ name: "ready", value }),
  );

  expect(result.current).toEqual({ name: "ready", value });
});

test("keeps a settled error for as long as a visitor stays on it", () => {
  const { result } = renderHook(() => useResearchPage({ name: "error" }));

  act(() => {
    vi.advanceTimersByTime(10_000);
  });
  expect(result.current).toEqual({ name: "error" });
});

test("demonstrates the loading preview and then hands the research back", () => {
  const { result, unmount } = renderHook(() =>
    useResearchPage({ name: "loading" }),
  );

  expect(result.current).toEqual({ name: "loading" });
  act(() => {
    vi.advanceTimersByTime(1_500);
  });
  expect(result.current).toEqual({ name: "ready" });
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

test("drops its pending preview timer when the visitor leaves the route", () => {
  const { unmount } = renderHook(() => useResearchPage({ name: "loading" }));

  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
