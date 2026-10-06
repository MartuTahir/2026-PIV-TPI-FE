import { FieldEntry, flattenFreeObject } from '../../../data-access/calibration-facade';

/** One line of the calibration profile as the ADMIN reads it: a field and its value as text. */
export type ProfileEntry = FieldEntry;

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
 * field it sends is shown (see `flattenFreeObject`) and the golden set and the rubric
 * come first.
 *
 * @param profile the answer of the facade, untouched.
 * @returns the lines, empty when the answer is not an object or has no fields.
 */
export function toProfileEntries(profile: unknown): ProfileEntry[] {
  return flattenFreeObject(profile).sort((a, b) => rankOf(a.key) - rankOf(b.key));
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
 * Position of a field among the lines: the golden set, the rubric, then the rest.
 *
 * @param key the field name or path.
 * @returns the rank; the lower, the earlier.
 */
function rankOf(key: string): number {
  const index = FIRST_FIELDS.findIndex(spellings => spellings.includes(key));
  return index === -1 ? FIRST_FIELDS.length : index;
}
