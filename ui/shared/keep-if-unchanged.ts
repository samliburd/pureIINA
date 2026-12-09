/**
 * Returns `previous` when `next` has the same numeric fields, otherwise `next`. Pass it to a
 * state setter (`setFrame((prev) => keepIfUnchanged(prev, next))`) so a message that repeats
 * the same geometry keeps the same object and React skips the re-render.
 */
export function keepIfUnchanged<T extends object>(previous: T | null, next: T): T {
  if (!previous) return next;
  const nextValues = next as Record<string, unknown>;
  const previousValues = previous as Record<string, unknown>;
  const keys = Object.keys(nextValues);
  if (keys.length !== Object.keys(previousValues).length) return next;
  for (const key of keys) {
    if (previousValues[key] !== nextValues[key]) return next;
  }
  return previous;
}
