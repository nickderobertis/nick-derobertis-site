import { expect, test } from "vitest";
import { must } from "./must";

test("returns a value that is there, falsy ones included", () => {
  expect(must(0, "a count")).toBe(0);
  expect(must("", "a name")).toBe("");
});

test("fails naming what was missing", () => {
  expect(() => must(undefined, "the first segment")).toThrow(
    "Expected the first segment, but there was none",
  );
  expect(() => must(null, "the chart")).toThrow(
    "Expected the chart, but there was none",
  );
});
