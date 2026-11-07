import { Criterion, toDimensionInputs } from './authoring-criteria';

/**
 * The request to the platform AI in three parts. The criteria block carries the weight of every
 * criterion and is never typed by the teacher: it is always rebuilt from the criteria, so the
 * weights the AI reads are the ones of the rubric. Only the text around it is editable. When the
 * block cannot be found in the text (`locked` is false) the whole text is editable, as a plain
 * prompt.
 */
export interface PromptParts {
  head: string;
  block: string;
  tail: string;
  locked: boolean;
}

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

/**
 * @param text a prompt, as suggested by the server or kept in this browser
 * @param criteria the criteria the prompt has to agree with
 * @returns the prompt split around the criteria block, or all of it as `head` when the block is
 *   not in it
 */
export function splitPrompt(text: string, criteria: readonly Criterion[]): PromptParts {
  const block = criteriaBlock(criteria);
  const at = block ? text.indexOf(block) : -1;
  if (at < 0) return { head: text, block: '', tail: '', locked: false };
  return {
    head: text.slice(0, at).replace(/\n$/, ''),
    block,
    tail: text.slice(at + block.length).replace(/^\n/, ''),
    locked: true,
  };
}

/** @returns the prompt the parts make; the inverse of {@link splitPrompt} */
export function joinPrompt(parts: PromptParts): string {
  // An empty head or tail adds no line, so the text sent is the one on screen.
  return parts.locked
    ? [parts.head, parts.block, parts.tail].filter(part => part !== '').join('\n')
    : parts.head;
}

/**
 * @returns whether the teacher's own text (around the locked criteria block) says something: the
 *   block alone is not a request
 */
export function hasOwnText(parts: Pick<PromptParts, 'head' | 'tail'>): boolean {
  return !!`${parts.head}${parts.tail}`.trim();
}

/** @returns whether the prompt has the criteria block of these criteria, with their weights */
export function agreesWithCriteria(text: string, criteria: readonly Criterion[]): boolean {
  return splitPrompt(text, criteria).locked;
}

const WEIGHT_LINE = /^- .+ \(clave \S+, peso [\d.]+ %\)$/m;

/**
 * @returns whether the prompt tells weights (the lines of a criteria block) that are not the ones
 *   of these criteria: it was made for other weights and has to be made again
 */
export function hasStaleWeights(text: string, criteria: readonly Criterion[]): boolean {
  return !agreesWithCriteria(text, criteria) && WEIGHT_LINE.test(text);
}
