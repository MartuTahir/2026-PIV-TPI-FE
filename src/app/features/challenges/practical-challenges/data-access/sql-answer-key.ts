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

/**
 * Tells whether a kind grades the state the script leaves instead of the rows it returns, so its
 * key needs a verification query. The backend rejects a data or definition key without one
 * (`SqlKind.needsVerifyQuery`, `SqlKeyValidator`); a query does not use it.
 * @param kind exercise kind
 * @returns true for data and definition exercises
 */
export const asksVerifyQuery = (kind: SqlKind): boolean => kind !== 'QUERY';

/**
 * Tells whether the setup asks for the rows of the dataset: a query runs on them, while a task
 * that changes data or defines tables starts from the schema alone.
 * @param kind exercise kind
 * @returns true for a query
 */
export const asksDatasetRows = (kind: SqlKind): boolean => kind === 'QUERY';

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
    ...(asksVerifyQuery(key.kind) || key.verifyQuery.trim()
      ? { verify_query: key.verifyQuery }
      : {}),
    compare: {
      ordered: key.ordered,
      column_names: key.columnNames,
      // Preserve invalid local input until validation, rather than silently storing zero.
      numeric_tolerance:
        key.numericTolerance.trim() && Number.isFinite(tolerance)
          ? tolerance
          : key.numericTolerance,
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

const asKind = (value: unknown): SqlKind | undefined => {
  const kind = typeof value === 'string' ? value.trim().toUpperCase() : undefined;
  return kind === 'DML' || kind === 'DDL' || kind === 'QUERY' ? kind : undefined;
};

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
  const kind = asKind(parsed['kind']);
  if (!kind) return undefined;
  const compare = isRecord(parsed['compare']) ? parsed['compare'] : {};
  const datasets = Array.isArray(parsed['datasets']) ? parsed['datasets'].filter(isRecord) : [];
  const empty = emptySqlAnswerKey();
  return {
    kind,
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
