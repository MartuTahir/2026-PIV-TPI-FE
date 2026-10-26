import { ChallengeType } from './practical-challenges.models';
import {
  asksDatasetRows,
  asksVerifyQuery,
  emptySqlAnswerKey,
  fromSqlAnswerKeyFile,
  toSqlAnswerKeyFile,
} from './sql-answer-key';

const validQuery = {
  ...emptySqlAnswerKey(),
  schema: 'CREATE TABLE department (id INT PRIMARY KEY, name NVARCHAR(50));',
  datasets: [
    { id: 'visible', seed: "INSERT INTO department VALUES (1, 'IT');" },
    { id: 'hidden-1', seed: "INSERT INTO department VALUES (2, 'HR');" },
  ],
  reference: 'SELECT name FROM department ORDER BY name',
};

describe('SQL answer key', () => {
  it('writes the layout the backend reads, with no verify query for a plain query', () => {
    const body = JSON.parse(toSqlAnswerKeyFile(validQuery)) as Record<string, unknown>;
    expect(body).toEqual({
      schema_version: 1,
      type: ChallengeType.SqlQuery,
      kind: 'QUERY',
      scoring_mode: 'ALL_OR_NOTHING',
      schema: validQuery.schema,
      datasets: validQuery.datasets,
      reference: validQuery.reference,
      compare: { ordered: false, column_names: 'MATCH', numeric_tolerance: 0 },
    });
  });

  it('writes the verify query of data and definition exercises and the typed tolerance', () => {
    const key = {
      ...validQuery,
      kind: 'DML' as const,
      verifyQuery: 'SELECT * FROM department',
      ordered: true,
      columnNames: 'IGNORE' as const,
      numericTolerance: '0.01',
    };
    const body = JSON.parse(toSqlAnswerKeyFile(key)) as {
      verify_query: string;
      compare: Record<string, unknown>;
    };
    expect(body.verify_query).toBe('SELECT * FROM department');
    expect(body.compare).toEqual({
      ordered: true,
      column_names: 'IGNORE',
      numeric_tolerance: 0.01,
    });
  });

  it('reads back what it wrote', () => {
    const key = { ...validQuery, scoringMode: 'PROPORTIONAL' as const, ordered: true };
    expect(fromSqlAnswerKeyFile(toSqlAnswerKeyFile(key))).toEqual({
      ...key,
      verifyQuery: '',
      numericTolerance: '0',
    });
  });

  it('does not read a key written by hand in plain YAML', () => {
    expect(
      fromSqlAnswerKeyFile('schema_version: 1\ntype: SQL_QUERY\nkind: QUERY\n'),
    ).toBeUndefined();
  });

  it('starts from a single visible dataset when the file has none', () => {
    expect(fromSqlAnswerKeyFile('{"kind":"DDL"}')?.datasets).toEqual([{ id: 'visible', seed: '' }]);
  });

  it('preserves a verification query when switching to QUERY without requiring or running it', () => {
    const body = JSON.parse(
      toSqlAnswerKeyFile({ ...validQuery, verifyQuery: 'SELECT 1' }),
    ) as Record<string, unknown>;
    expect(body['verify_query']).toBe('SELECT 1');
  });

  it('asks for the verification query of data and definition tasks, and the rows of a query', () => {
    expect(asksVerifyQuery('QUERY')).toBe(false);
    expect(asksVerifyQuery('DML')).toBe(true);
    expect(asksVerifyQuery('DDL')).toBe(true);
    expect(asksDatasetRows('QUERY')).toBe(true);
    expect(asksDatasetRows('DML')).toBe(false);
    expect(asksDatasetRows('DDL')).toBe(false);
  });
});
