/**
 * True when the whole value matches the pattern. Backoffice applies `pattern` with Java's
 * `matches`, which has to match the entire text, not only a part of it.
 */
export function matchesWholePattern(
  value: string | null | undefined,
  pattern: string | null | undefined,
): boolean {
  if (typeof value !== 'string' || typeof pattern !== 'string' || pattern.trim() === '') {
    return false;
  }
  try {
    return new RegExp(`^(?:${pattern})$`).test(value);
  } catch {
    return false;
  }
}
