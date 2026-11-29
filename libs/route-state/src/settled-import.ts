/** The fields React's `use()` reads off a promise it has seen settle. */
interface SettledFields<T> {
  status?: "fulfilled" | "rejected";
  value?: T;
  reason?: unknown;
}

/**
 * Records on a dynamic import how it settled, in the `status`, `value` and
 * `reason` fields React's `use()` reads. A route page starts its content chunk
 * loading the moment its own module loads and reads it with `use()` on every
 * render: while the chunk is in flight the page suspends to its skeleton, and
 * once it has arrived `use()` returns it at once, so a warmed route renders
 * without ever showing the skeleton and without calling `use()` conditionally.
 */
export function settledImport<T>(load: Promise<T>): Promise<T> {
  const settled: Promise<T> & SettledFields<T> = load;
  load.then(
    (value) => {
      settled.status = "fulfilled";
      settled.value = value;
    },
    (reason: unknown) => {
      settled.status = "rejected";
      settled.reason = reason;
    },
  );
  return load;
}
