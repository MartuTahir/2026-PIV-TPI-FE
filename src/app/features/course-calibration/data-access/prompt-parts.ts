import { Criterion, toDimensionInputs } from './authoring-criteria';

/*
 * The request to the platform AI is one text the teacher edits whole. It names every criterion
 * with its weight, as the server suggests it; these helpers tell whether those weights are still
 * the ones of the rubric, so the screen can warn before sending contradictory numbers.
 */

/**
 * @param criteria the criteria of the rubric
 * @returns the lines the server writes in the suggested prompt, one per criterion, with its key
 *   and its weight (`- Claridad (clave claridad, peso 40 %)`)
 */
export function criteriaBlock(criteria: readonly Criterion[]): string {
  return toDimensionInputs(criteria)
    .map(item => `- ${item.name} (clave ${item.key}, peso ${item.weight} %)`)
    .join('\n');
}

/** @returns whether the prompt has the criteria block of these criteria, with their weights */
export function agreesWithCriteria(text: string, criteria: readonly Criterion[]): boolean {
  const block = criteriaBlock(criteria);
  return !!block && text.includes(block);
}

const WEIGHT_LINE = /^- .+ \(clave \S+, peso [\d.]+ %\)$/m;

/**
 * @returns whether the prompt tells weights (the lines of a criteria block) that are not the ones
 *   of these criteria: it was made for other weights. A prompt without such lines says nothing
 *   about weights and is never stale.
 */
export function hasStaleWeights(text: string, criteria: readonly Criterion[]): boolean {
  return !agreesWithCriteria(text, criteria) && WEIGHT_LINE.test(text);
}
