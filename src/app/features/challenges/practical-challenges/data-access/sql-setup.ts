import { ANSWER_KEY_PATH } from './inline-answer-key';
import { SqlAnswerKeyDraft, needsVerifyQuery, sqlAnswerKeyProblems } from './sql-answer-key';

/**
 * Model of the setup wizard of an SQL challenge: its three steps, the checks that keep it from
 * being saved (each one tied to the step and the field that solves it) and the state of the run of
 * the reference solution the server does when the content is checked.
 */

/** Longest name of a challenge the engine accepts. */
export const SQL_TITLE_MAX_LENGTH = 100;

/** The steps of the wizard, in order. */
export const SQL_SETUP_STEPS = ['statement', 'data', 'grading'] as const;

/** One step of the wizard. */
export type SqlSetupStep = (typeof SQL_SETUP_STEPS)[number];

/** A field of the wizard a problem points at, so the wizard can take the focus to it. */
export type SqlSetupField =
  'title' | 'statement' | 'schema' | 'datasets' | 'reference' | 'verifyQuery' | 'tolerance';

/** Something that keeps the setup from being saved. */
export interface SqlSetupProblem {
  readonly field: SqlSetupField;
  readonly step: SqlSetupStep;
  /** Translation key of the message, which says what to do. */
  readonly messageKey: string;
  readonly params?: Readonly<Record<string, string | number>>;
}

/** The answer key problems, by the field that solves them. */
const KEY_PROBLEM_FIELDS: Readonly<Record<string, SqlSetupField>> = {
  'sqlAuthoring.problems.schema': 'schema',
  'sqlAuthoring.problems.reference': 'reference',
  'sqlAuthoring.problems.verifyQuery': 'verifyQuery',
  'sqlAuthoring.problems.datasetCount': 'datasets',
  'sqlAuthoring.problems.datasetId': 'datasets',
  'sqlAuthoring.problems.tolerance': 'tolerance',
};

/** The step of each field. */
const FIELD_STEPS: Readonly<Record<SqlSetupField, SqlSetupStep>> = {
  title: 'statement',
  statement: 'statement',
  schema: 'data',
  datasets: 'data',
  reference: 'grading',
  verifyQuery: 'grading',
  tolerance: 'grading',
};

/**
 * Lists what keeps the setup from being saved, in the order of the wizard, so the first one is
 * the first field the professor meets.
 * @param title name of the challenge
 * @param statement statement the student reads
 * @param key the answer key
 * @returns the problems, empty when the setup can be saved
 */
export const sqlSetupProblems = (
  title: string,
  statement: string,
  key: SqlAnswerKeyDraft,
): SqlSetupProblem[] => {
  const problems: SqlSetupProblem[] = [];
  const name = title.trim();
  if (!name) {
    problems.push({ field: 'title', step: 'statement', messageKey: 'sqlSetup.errors.title' });
  } else if (name.length > SQL_TITLE_MAX_LENGTH) {
    problems.push({
      field: 'title',
      step: 'statement',
      messageKey: 'sqlSetup.errors.titleTooLong',
      params: { max: SQL_TITLE_MAX_LENGTH },
    });
  }
  if (!statement.trim()) {
    problems.push({
      field: 'statement',
      step: 'statement',
      messageKey: 'sqlSetup.errors.statement',
    });
  }
  for (const messageKey of sqlAnswerKeyProblems(key)) {
    const field = KEY_PROBLEM_FIELDS[messageKey] ?? 'reference';
    problems.push({ field, step: FIELD_STEPS[field], messageKey });
  }
  const order = (problem: SqlSetupProblem): number => SQL_SETUP_STEPS.indexOf(problem.step);
  return problems.sort((first, second) => order(first) - order(second));
};

/**
 * Where the run of the reference solution stands. The server runs it with the loaded data when it
 * checks the saved content; there is no endpoint that returns its rows, so the wizard reports
 * whether it ran.
 */
export type SqlReferenceStatus = 'unsaved' | 'checking' | 'ok' | 'failed' | 'stale' | 'unknown';

/** The state of the reference run, with what the server said when it failed. */
export interface SqlReferenceCheck {
  readonly status: SqlReferenceStatus;
  readonly detail?: string;
}

/**
 * Tells whether two keys would run differently: another kind, schema, data, solution or
 * verification query. The comparison rules do not change what the reference returns.
 * @param first a key
 * @param second another key
 * @returns whether the reference has to run again
 */
export const sqlRunInputsDiffer = (first: SqlAnswerKeyDraft, second: SqlAnswerKeyDraft): boolean =>
  first.kind !== second.kind ||
  first.schema !== second.schema ||
  first.reference !== second.reference ||
  (needsVerifyQuery(first.kind) && first.verifyQuery !== second.verifyQuery) ||
  first.datasets.length !== second.datasets.length ||
  first.datasets.some(
    (dataset, index) =>
      dataset.id !== second.datasets[index]?.id || dataset.seed !== second.datasets[index]?.seed,
  );

/**
 * What the content check says about the answer key: the problem the server found running it, or
 * that the key is missing.
 * @param missing pieces the content check reports as missing
 * @returns the problem text, an empty text when the key is missing, or undefined when it passed
 */
export const answerKeyProblemOf = (missing: readonly string[]): string | undefined => {
  const prefix = `${ANSWER_KEY_PATH}: `;
  const problem = missing.find(piece => piece.startsWith(prefix));
  if (problem) return problem.slice(prefix.length);
  return missing.includes(ANSWER_KEY_PATH) ? '' : undefined;
};
