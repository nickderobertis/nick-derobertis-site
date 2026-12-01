/**
 * `value`, or a clear failure naming `what` was missing. The specs reach the
 * segments, buttons and elements they drive through it, so a missing one fails
 * the test at the step that needed it rather than being asserted present.
 */
export function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined)
    throw new Error(`Expected ${what}, but there was none`);
  return value;
}
