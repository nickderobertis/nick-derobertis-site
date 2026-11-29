import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useCoursesPage } from "./use-courses-page";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

test("shows the courses when the route asks for nothing", () => {
  const { result } = renderHook(() => useCoursesPage());

  expect(result.current).toBe("default");
});

test("keeps a settled preview state for as long as a visitor stays on it", () => {
  const { result } = renderHook(() => useCoursesPage("empty"));

  act(() => {
    vi.advanceTimersByTime(10_000);
  });
  expect(result.current).toBe("empty");
});

test("demonstrates the loading preview and then hands the courses back", () => {
  const { result } = renderHook(() => useCoursesPage("loading"));

  expect(result.current).toBe("loading");
  act(() => {
    vi.advanceTimersByTime(1_500);
  });
  expect(result.current).toBe("default");
});

test("drops its pending preview timer when the visitor leaves the route", () => {
  const { unmount } = renderHook(() => useCoursesPage("loading"));

  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
