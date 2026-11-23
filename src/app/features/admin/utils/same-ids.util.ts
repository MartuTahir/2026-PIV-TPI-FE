/**
 * Whether two lists of ids hold the same ids in the same order. `null` (every course, for the
 * course filters) only equals `null`. Signals use it as `equal`, so a new array with the same ids
 * does not read again.
 *
 * @param left one list, or null
 * @param right the other list, or null
 * @returns true when both hold the same ids in the same order
 */
export function sameIds(left: readonly string[] | null, right: readonly string[] | null): boolean {
  return (
    left === right ||
    (left !== null &&
      right !== null &&
      left.length === right.length &&
      left.every((id, index) => id === right[index]))
  );
}
