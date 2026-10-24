/** True for a whole number greater than or equal to 0 written with digits only. */
export function isNonNegativeInteger(raw: string): boolean {
  return /^\d+$/.test(raw);
}

/** True when the text compiles as a regular expression. */
export function isValidRegex(pattern: string): boolean {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

/**
 * True when the whole value matches the pattern. Backoffice applies `pattern` with Java's
 * `matches`, which has to match the entire text, not only a part of it.
 */
export function matchesWholePattern(value: string, pattern: string): boolean {
  try {
    return new RegExp(`^(?:${pattern})$`).test(value);
  } catch {
    return false;
  }
}

/** Number of elements of a JSON list written as text, or null when it is not a list. */
export function jsonListLength(raw: string): number | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : null;
  } catch {
    return null;
  }
}
