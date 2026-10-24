import { InlineScoringMode } from './inline-answer-key';
import { ChallengeType } from './practical-challenges.models';
import { SqlKind } from './sql-attempt.models';

/**
 * Authoring model of the answer key of an SQL challenge. The key lives in the hidden `tests`
 * branch of the template repository at the same path as the other inline keys. The editor writes
 * it as JSON, which is also valid YAML, so the backend reads it as is. A key written by hand in
 * plain YAML is not editable in the form: the page keeps it untouched.
 */

/** Repository path of the optional text the student's editor starts with. */
export const SQL_STARTER_PATH = 'starter.sql';

/** Most datasets a key may hold (the first one is the visible one). */
export const SQL_MAX_DATASETS = 5;

/** Identifier of the dataset the student sees. */
export const SQL_VISIBLE_DATASET_ID = 'visible';

/** How the column labels of the result are compared. */
export type SqlColumnNames = 'MATCH' | 'IGNORE';

/** A dataset: the rows the script runs on. */
export interface SqlDatasetDraft {
  readonly id: string;
  readonly seed: string;
}

/** The editable SQL answer key. */
export interface SqlAnswerKeyDraft {
  readonly kind: SqlKind;
  readonly scoringMode: InlineScoringMode;
  readonly schema: string;
  readonly datasets: readonly SqlDatasetDraft[];
  readonly reference: string;
  readonly verifyQuery: string;
  readonly ordered: boolean;
  readonly columnNames: SqlColumnNames;
  /** Kept as text so a half typed number does not jump around while the professor writes. */
  readonly numericTolerance: string;
}

const DATASET_ID = /^[A-Za-z0-9_-]+$/;

/**
 * Tells whether a kind grades the state the script leaves instead of the rows it returns.
 * @param kind exercise kind
 * @returns true for data and definition exercises, which need a verification query
 */
export const needsVerifyQuery = (kind: SqlKind): boolean => kind !== 'QUERY';

/**
 * Empty key of a new SQL challenge, with its visible dataset ready to fill.
 * @returns a key with a visible dataset and nothing else
 */
export const emptySqlAnswerKey = (): SqlAnswerKeyDraft => ({
  kind: 'QUERY',
  scoringMode: 'ALL_OR_NOTHING',
  schema: '',
  datasets: [{ id: SQL_VISIBLE_DATASET_ID, seed: '' }],
  reference: '',
  verifyQuery: '',
  ordered: false,
  columnNames: 'MATCH',
  numericTolerance: '0',
});

/**
 * Writes the answer key file.
 * @param key the answer key
 * @returns the file content, JSON (valid YAML)
 */
export const toSqlAnswerKeyFile = (key: SqlAnswerKeyDraft): string => {
  const tolerance = Number(key.numericTolerance.trim());
  const body = {
    schema_version: 1,
    type: ChallengeType.SqlQuery,
    kind: key.kind,
    scoring_mode: key.scoringMode,
    schema: key.schema,
    datasets: key.datasets.map(dataset => ({ id: dataset.id.trim(), seed: dataset.seed })),
    reference: key.reference,
    ...(needsVerifyQuery(key.kind) ? { verify_query: key.verifyQuery } : {}),
    compare: {
      ordered: key.ordered,
      column_names: key.columnNames,
      numeric_tolerance: Number.isFinite(tolerance) ? tolerance : 0,
    },
  };
  return `${JSON.stringify(body, null, 2)}\n`;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asText = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

const asKind = (value: unknown): SqlKind =>
  value === 'DML' || value === 'DDL' || value === 'QUERY' ? value : 'QUERY';

/**
 * Reads an answer key file written by {@link toSqlAnswerKeyFile} (or any JSON key).
 * @param content the file content
 * @returns the answer key, or undefined when the file is not JSON
 */
export const fromSqlAnswerKeyFile = (content: string): SqlAnswerKeyDraft | undefined => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return undefined;
  }
  if (!isRecord(parsed)) return undefined;
  const compare = isRecord(parsed['compare']) ? parsed['compare'] : {};
  const datasets = Array.isArray(parsed['datasets']) ? parsed['datasets'].filter(isRecord) : [];
  const empty = emptySqlAnswerKey();
  return {
    kind: asKind(parsed['kind']),
    scoringMode: parsed['scoring_mode'] === 'PROPORTIONAL' ? 'PROPORTIONAL' : 'ALL_OR_NOTHING',
    schema: asText(parsed['schema']),
    datasets: datasets.length
      ? datasets.map(dataset => ({ id: asText(dataset['id']), seed: asText(dataset['seed']) }))
      : empty.datasets,
    reference: asText(parsed['reference']),
    verifyQuery: asText(parsed['verify_query']),
    ordered: compare['ordered'] === true,
    columnNames: compare['column_names'] === 'IGNORE' ? 'IGNORE' : 'MATCH',
    numericTolerance:
      compare['numeric_tolerance'] == null ? '0' : asText(compare['numeric_tolerance']),
  };
};

/**
 * Next free identifier for a hidden dataset.
 * @param key the answer key
 * @returns `hidden-N`, the first one no dataset uses
 */
export const nextDatasetId = (key: SqlAnswerKeyDraft): string => {
  const used = new Set(key.datasets.map(dataset => dataset.id));
  let number = 1;
  while (used.has(`hidden-${number}`)) number++;
  return `hidden-${number}`;
};

/**
 * Lists what keeps an SQL answer key from being saved, so the form can say it before the backend
 * does. The backend still runs the reference on the real engine and reports what fails there.
 * @param key the answer key
 * @returns translation keys of the problems, empty when the key is valid
 */
export const sqlAnswerKeyProblems = (key: SqlAnswerKeyDraft): string[] => {
  const problems: string[] = [];
  if (!key.schema.trim()) problems.push('sqlAuthoring.problems.schema');
  if (!key.reference.trim()) problems.push('sqlAuthoring.problems.reference');
  if (needsVerifyQuery(key.kind) && !key.verifyQuery.trim()) {
    problems.push('sqlAuthoring.problems.verifyQuery');
  }
  const ids = key.datasets.map(dataset => dataset.id.trim());
  if (ids.length === 0 || ids.length > SQL_MAX_DATASETS) {
    problems.push('sqlAuthoring.problems.datasetCount');
  }
  if (ids.some(id => !DATASET_ID.test(id)) || new Set(ids).size !== ids.length) {
    problems.push('sqlAuthoring.problems.datasetId');
  }
  const tolerance = Number(key.numericTolerance.trim() || '0');
  if (!Number.isFinite(tolerance) || tolerance < 0)
    problems.push('sqlAuthoring.problems.tolerance');
  return problems;
};
