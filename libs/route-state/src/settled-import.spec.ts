import { expect, test } from "vitest";
import { settledImport } from "./settled-import.ts";

test("records the module an import resolved to, as use() reads it", async () => {
  const module = { default: "content" };
  const load = settledImport(Promise.resolve(module));

  expect(Reflect.get(load, "status")).toBeUndefined();
  await expect(load).resolves.toBe(module);
  expect(load).toMatchObject({ status: "fulfilled", value: module });
});

test("records why an import failed and still rejects for its reader", async () => {
  const failure = new Error("chunk failed to load");
  const load = settledImport(Promise.reject(failure));

  await expect(load).rejects.toBe(failure);
  expect(load).toMatchObject({ status: "rejected", reason: failure });
});
