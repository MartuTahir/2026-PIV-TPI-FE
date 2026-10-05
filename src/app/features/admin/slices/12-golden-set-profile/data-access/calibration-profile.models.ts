/** One line of the calibration profile as the ADMIN reads it: a field and its value as text. */
export interface ProfileEntry {
  /** Field name as T07 sends it; a nested field keeps its path (`extra.kept`). */
  key: string;

  /** Value written as text; a dash when T07 sends it empty. */
  value: string;
}

/** What a field with no value shows. */
const EMPTY_VALUE = '—';

/** Fields shown first, in this order, each under the spellings T07 may use. */
const FIRST_FIELDS: readonly (readonly string[])[] = [
  ['goldenSetVersionId', 'golden_set_version_id'],
  ['rubricVersionId', 'rubric_version_id'],
];

/** Spanish names of the fields the Backoffice knows; any other keeps its own name. */
const FIELD_LABELS: Readonly<Record<string, string>> = {
  goldenSetVersionId: 'Versión del golden set',
  golden_set_version_id: 'Versión del golden set',
  rubricVersionId: 'Versión de la rúbrica',
  rubric_version_id: 'Versión de la rúbrica',
};

/**
 * Turns the institutional calibration profile into the lines to show. T07 owns the
 * profile and declares its schema as a free object, so no field is required: every
 * field it sends is shown, a nested object is flattened with a dotted key, and the
 * golden set and the rubric come first.
 *
 * @param profile the answer of the facade, untouched.
 * @returns the lines, empty when the answer is not an object or has no fields.
 */
export function toProfileEntries(profile: unknown): ProfileEntry[] {
  if (!isPlainObject(profile)) {
    return [];
  }
  return flatten(profile, '').sort((a, b) => rankOf(a.key) - rankOf(b.key));
}

/**
 * Spanish name of a profile field.
 *
 * @param key the field as T07 sends it.
 * @returns the name to show, or the key itself when the field is not known.
 */
export function profileLabelOf(key: string): string {
  return FIELD_LABELS[key] ?? key;
}

/**
 * Flattens an object into lines, one per field that carries a value.
 *
 * @param source the object to read.
 * @param prefix path of the object inside the profile; empty for the root.
 * @returns the lines, in the order T07 sends them.
 */
function flatten(source: Record<string, unknown>, prefix: string): ProfileEntry[] {
  return Object.entries(source).flatMap(([name, value]) => {
    const key = prefix === '' ? name : `${prefix}.${name}`;
    if (isPlainObject(value) && Object.keys(value).length > 0) {
      return flatten(value, key);
    }
    return [{ key, value: render(value) }];
  });
}

/**
 * Writes a value as text.
 *
 * @param value a scalar, a list, an empty object or nothing.
 * @returns the text to show.
 */
function render(value: unknown): string {
  if (Array.isArray(value)) {
    return renderList(value);
  }
  return isScalar(value) ? String(value) : EMPTY_VALUE;
}

/**
 * Writes a list: scalars joined by commas, anything else as JSON.
 *
 * @param list the list T07 sent.
 * @returns the text to show.
 */
function renderList(list: unknown[]): string {
  if (list.length === 0) {
    return EMPTY_VALUE;
  }
  return list.every(isScalar) ? list.join(', ') : JSON.stringify(list);
}

/**
 * Position of a field among the lines: the golden set, the rubric, then the rest.
 *
 * @param key the field name or path.
 * @returns the rank; the lower, the earlier.
 */
function rankOf(key: string): number {
  const index = FIRST_FIELDS.findIndex(spellings => spellings.includes(key));
  return index === -1 ? FIRST_FIELDS.length : index;
}

/**
 * Whether a value is a scalar that can be written as text.
 *
 * @param value the value.
 * @returns true for strings, numbers and booleans.
 */
function isScalar(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

/**
 * Whether a value is an object that is neither a list nor null.
 *
 * @param value the value.
 * @returns true for a plain object.
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
