/** Result of reading the JSON the admin typed for a parameter value. */
export type JsonValueResult =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly reason: 'syntax'; readonly detail: string }
  | { readonly ok: false; readonly reason: 'type' };

/** The JSON text of a value, indented so it can be edited by hand. */
export function stringifyValue(value: unknown): string {
  return value === undefined ? '' : JSON.stringify(value, null, 2);
}

/**
 * Reads the JSON text of a value. It also keeps the kind of the value (number, text, object,
 * list...) the parameter has now: changing it is never an edit of that parameter, and the visual
 * editor could not draw it afterwards.
 *
 * @param text what the admin typed
 * @param current value the parameter has now
 */
export function parseJsonValue(text: string, current: unknown): JsonValueResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return { ok: false, reason: 'syntax', detail: error instanceof Error ? error.message : '' };
  }
  return kindOf(parsed) === kindOf(current)
    ? { ok: true, value: parsed }
    : { ok: false, reason: 'type' };
}

function kindOf(value: unknown): string {
  if (value === null) return 'null';
  return Array.isArray(value) ? 'array' : typeof value;
}
