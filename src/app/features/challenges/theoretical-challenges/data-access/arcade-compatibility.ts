import { parseStatementSegments } from './statement-segments';
import { StudentQuestion } from './student-attempt.models';

/**
 * Longest statement the arcade sign can show without covering the scene (plan D-D, 6.3). Set by
 * eye from the sign's font size and its height in the scene; calibrate with a real question.
 */
export const MAX_ARCADE_STATEMENT_CHARS = 350;

/** Most lines the statement and the options can take together in the arcade. */
export const MAX_ARCADE_LINES = 12;

/** Longest option the arcade doors and the sign can show on one line. */
export const MAX_ARCADE_OPTION_CHARS = 120;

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
 * Whether a question can be answered in the arcade (plan D-D). A question is not compatible when
 * its statement or an option holds a code block, when the statement is too long, when an option
 * is too long, or when the text has too many lines. Those questions can only be answered in the
 * classic view, so a quiz with one of them offers the classic view only.
 * @param question the question as the student gets it
 * @returns true when the arcade can show the whole question
 */
export function isArcadeCompatible(
  question: Pick<StudentQuestion, 'statement' | 'payload'>,
): boolean {
  const options = textsOf(question.payload);
  const statement = question.statement;
  const texts = [statement, ...options];

  if (statement.length > MAX_ARCADE_STATEMENT_CHARS) return false;
  if (options.some(option => option.length > MAX_ARCADE_OPTION_CHARS)) return false;
  if (texts.some(text => parseStatementSegments(text).some(segment => segment.kind === 'code'))) {
    return false;
  }

  const lines = texts.reduce((total, text) => total + text.split('\n').length, 0);
  return lines <= MAX_ARCADE_LINES;
}
