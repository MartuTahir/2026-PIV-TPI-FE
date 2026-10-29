import { parseStatementSegments } from './statement-segments';
import { StudentQuestion } from './student-attempt.models';

/**
 * Collects every string of a question's payload: the options of a choice, the items of an
 * ordering or matching, the blanks of a cloze. Numbers and flags are not text and do not count.
 * @param value a payload, or a part of one
 * @returns the strings, in order
 */
function textsOf(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(textsOf);
  if (value !== null && typeof value === 'object') return Object.values(value).flatMap(textsOf);
  return [];
}

/**
 * Whether a question can be answered in the arcade (plan D-D). Only a code block keeps a question
 * out: a long statement or a long option is shown by the arcade's question dialog, which scrolls,
 * so length no longer sends a quiz to the classic view. A quiz with a code block offers the
 * classic view only.
 * @param question the question as the student gets it
 * @returns true when the arcade can show the whole question
 */
export function isArcadeCompatible(
  question: Pick<StudentQuestion, 'statement' | 'payload'>,
): boolean {
  const texts = [question.statement, ...textsOf(question.payload)];
  return !texts.some(text => parseStatementSegments(text).some(segment => segment.kind === 'code'));
}
