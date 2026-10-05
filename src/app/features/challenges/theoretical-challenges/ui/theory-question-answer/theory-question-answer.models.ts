/**
 * The response each corrector of the theoretical-challenge service reads.
 * The keys are the backend's (`MultipleChoiceCorrector`, `OrderingCorrector`...):
 * a response in any other shape is graded as wrong, never rejected.
 */

/** `MULTIPLE_CHOICE`: the index of the chosen option, or chosen indices for multiple answers. */
export interface MultipleChoiceResponse {
  selectedIndex?: number;
  selectedIndexes?: number[];
}

/** `TRUE_FALSE` and `NUMERIC`: the value itself. */
export interface ValueResponse<T> {
  value: T;
}

/** `SHORT_ANSWER`: the typed text. */
export interface ShortAnswerResponse {
  answer: string;
}

/**
 * `OPEN_ANSWER` (HU13): the free text, in the same shape as `SHORT_ANSWER`.
 * No corrector reads it: a professor grades it later.
 */
export type OpenAnswerResponse = ShortAnswerResponse;

/** `ORDERING`: every element, in the order the student chose. */
export interface OrderingResponse {
  order: string[];
}

/** One pair chosen in a `MATCHING` or `RANDOM_MATCHING` question. */
export interface MatchingPair {
  left: string;
  right: string;
}

/** `MATCHING` and `RANDOM_MATCHING`: the chosen pairs. */
export interface MatchingResponse {
  pairs: MatchingPair[];
}

/** `MISSING_WORD`: the chosen option of each gap, by index; -1 when not chosen. */
export interface MissingWordResponse {
  selectedIndexes: number[];
}

/** Question types this front can answer. */
export const ANSWERABLE_TYPES = [
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
  'SHORT_ANSWER',
  'NUMERIC',
  'ORDERING',
  'MATCHING',
  'RANDOM_MATCHING',
  'MISSING_WORD',
  'OPEN_ANSWER',
] as const;

/**
 * Tells whether the student can answer a question of this type here.
 * @param type the question type, as the backend sends it
 * @returns true when there is an input for it
 */
export const isAnswerable = (type: string): boolean =>
  (ANSWERABLE_TYPES as readonly string[]).includes(type);

/**
 * Reads a field of a saved response, which may be absent or of another shape.
 * @param response the saved response
 * @param key      the field
 * @returns the value, or undefined
 */
export const responseField = (response: unknown, key: string): unknown =>
  response !== null && typeof response === 'object'
    ? (response as Record<string, unknown>)[key]
    : undefined;

/**
 * The current order of an `ORDERING` question: the saved one if it has every
 * element, otherwise the order the payload offers.
 * @param response the saved response
 * @param items    the elements the payload offers
 * @returns the order to show
 */
export const currentOrder = (response: unknown, items: readonly string[]): string[] => {
  const saved = responseField(response, 'order');
  const valid =
    Array.isArray(saved) &&
    saved.length === items.length &&
    items.every(item => saved.includes(item));
  return valid ? [...(saved as string[])] : [...items];
};

/**
 * Moves one element of an order, returning a new array.
 * @param order     the current order
 * @param fromIndex the element to move
 * @param toIndex   where it goes
 * @returns the new order, or the same one when the move is out of range
 */
export const move = (order: readonly string[], fromIndex: number, toIndex: number): string[] => {
  if (toIndex < 0 || toIndex >= order.length) {
    return [...order];
  }
  const next = [...order];
  [next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
  return next;
};

/**
 * The right element chosen for one left element of a matching question.
 * @param response the saved response
 * @param left     the left element
 * @returns the chosen right element, or '' when none
 */
export const matchedRight = (response: unknown, left: string): string => {
  const pairs = responseField(response, 'pairs');
  if (!Array.isArray(pairs)) {
    return '';
  }
  const pair = (pairs as MatchingPair[]).find(candidate => candidate.left === left);
  return pair?.right ?? '';
};

/**
 * Sets the right element of one left element, keeping the other pairs.
 * @param response the saved response
 * @param left     the left element
 * @param right    the chosen right element; '' removes the pair
 * @returns the new response
 */
export const withPair = (response: unknown, left: string, right: string): MatchingResponse => {
  const pairs = responseField(response, 'pairs');
  const others = (Array.isArray(pairs) ? (pairs as MatchingPair[]) : []).filter(
    pair => pair.left !== left,
  );
  return { pairs: right === '' ? others : [...others, { left, right }] };
};

/**
 * Sets the chosen option of one `MISSING_WORD` gap.
 * @param response  the saved response
 * @param gapCount  how many gaps the text has
 * @param gapIndex  the gap
 * @param option    the chosen option index, or -1
 * @returns the new response
 */
export const withGap = (
  response: unknown,
  gapCount: number,
  gapIndex: number,
  option: number,
): MissingWordResponse => {
  const saved = responseField(response, 'selectedIndexes');
  const selectedIndexes = Array.from({ length: gapCount }, (_, index) =>
    Array.isArray(saved) && typeof saved[index] === 'number' ? saved[index] : -1,
  );
  selectedIndexes[gapIndex] = option;
  return { selectedIndexes };
};

/**
 * Reads the selected indices of a `MULTIPLE_CHOICE` response, whether stored
 * as `selectedIndexes` or single `selectedIndex`.
 * @param response the saved response
 * @returns array of selected indices
 */
export const selectedIndexes = (response: unknown): number[] => {
  const indexes = responseField(response, 'selectedIndexes');
  if (Array.isArray(indexes)) {
    return indexes.filter((i): i is number => typeof i === 'number');
  }
  const single = responseField(response, 'selectedIndex');
  if (typeof single === 'number') {
    return [single];
  }
  return [];
};

/**
 * Toggles one option index in a multiple choice response.
 * @param response the current response
 * @param index the option index to toggle
 * @returns the new response with sorted selectedIndexes, or undefined if empty
 */
export const withToggledIndex = (
  response: unknown,
  index: number,
): MultipleChoiceResponse | undefined => {
  const current = selectedIndexes(response);
  const next = current.includes(index)
    ? current.filter(i => i !== index)
    : [...current, index].sort((a, b) => a - b);
  return next.length === 0 ? undefined : { selectedIndexes: next };
};
