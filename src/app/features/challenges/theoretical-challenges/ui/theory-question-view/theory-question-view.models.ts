/** Shape of `payload` when `type` is `MULTIPLE_CHOICE`. */
export interface MultipleChoicePayload {
  options: string[];
  multipleAnswers?: boolean;
}

/** Shape of `payload` when `type` is `MATCHING` or `RANDOM_MATCHING`. */
export interface MatchingPayload {
  left: string[];
  right: string[];
}

/** Shape of `payload` when `type` is `OPEN_ANSWER` (HU13): the instructions, never the rubric. */
export interface OpenAnswerPayload {
  instructions: string;
}

/** Shape of `payload` when `type` is `ORDERING`. */
export interface OrderingPayload {
  items: string[];
}

/** One gap of a `MISSING_WORD` payload, with the options offered for it. */
export interface MissingWordGap {
  options: string[];
}

/** Shape of `payload` when `type` is `MISSING_WORD`. */
export interface MissingWordPayload {
  text: string;
  gaps: MissingWordGap[];
}

/** One chunk of `MISSING_WORD` text, already split around its `___` markers. */
export interface MissingWordSegment {
  textBefore: string;
  gap?: MissingWordGap;
}

/**
 * Splits a `MISSING_WORD` text on its `___` markers and zips each gap with the
 * text that precedes it, so the template can render them in order.
 * @param text the text with one `___` marker per gap
 * @param gaps the gaps, in the same order as their markers
 * @returns the text chunks, each with the gap that follows it, if any
 */
export const splitMissingWordText = (
  text: string,
  gaps: readonly MissingWordGap[],
): MissingWordSegment[] => {
  const parts = text.split('___');
  return parts.map((textBefore, index) => ({ textBefore, gap: gaps[index] }));
};
