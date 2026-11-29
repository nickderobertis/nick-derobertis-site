import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useSoftwarePage } from "./use-software-page";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

test("shows the projects when the route asks for nothing", () => {
  const { result } = renderHook(() => useSoftwarePage());

  expect(result.current).toBe("default");
});

test("keeps a settled preview state for as long as a visitor stays on it", () => {
  const { result } = renderHook(() => useSoftwarePage("error"));

  act(() => {
    vi.advanceTimersByTime(10_000);
  });
  expect(result.current).toBe("error");
});

test("demonstrates the loading preview and then hands the projects back", () => {
  const { result } = renderHook(() => useSoftwarePage("loading"));

  expect(result.current).toBe("loading");
  act(() => {
    vi.advanceTimersByTime(1_499);
  });
  expect(result.current).toBe("loading");
  act(() => {
    vi.advanceTimersByTime(1);
  });
  expect(result.current).toBe("default");
});

test("drops its pending preview timer when the visitor leaves the route", () => {
  const { unmount } = renderHook(() => useSoftwarePage("loading"));

  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
