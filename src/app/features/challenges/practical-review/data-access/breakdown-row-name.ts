import type { BreakdownRow } from './attempt-feedback.rules';

/** Engine dimensions the dictionary names; a plan item can carry one of them as its id. */
const DIMENSION_IDS: ReadonlySet<string> = new Set([
  'CORRECTNESS',
  'PERFORMANCE',
  'COMPLEXITY',
  'STYLE',
]);

/** `short_functions` as `Short functions`: the id said in words, for a row nobody gave a name. */
export function humanizeCriterionId(id: string): string {
  const words = id.replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The name the student reads for a row of the breakdown. A name the teacher or the correction gave
 * wins. A row whose label is only its own id (the back sends none for the items of a grading plan)
 * is named through the dictionary when it is an engine dimension, and said in words otherwise, so
 * the screen never shows a bare identifier such as `short_functions`.
 * @param row the row to name
 * @param dimensionName translates an engine dimension, such as `CORRECTNESS`
 */
export function breakdownRowName(
  row: BreakdownRow,
  dimensionName: (dimension: string) => string,
): string {
  if (row.label === null) return dimensionName(row.dimension ?? '');
  if (row.label !== row.id) return row.label;
  const dimension = row.id.toUpperCase();
  return DIMENSION_IDS.has(dimension) ? dimensionName(dimension) : humanizeCriterionId(row.id);
}
