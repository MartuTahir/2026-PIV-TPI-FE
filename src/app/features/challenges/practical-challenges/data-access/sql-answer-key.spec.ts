import { ChallengeType } from './practical-challenges.models';
import {
  SQL_MAX_DATASETS,
  emptySqlAnswerKey,
  fromSqlAnswerKeyFile,
  nextDatasetId,
  sqlAnswerKeyProblems,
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

  it('picks the first free hidden dataset id', () => {
    expect(nextDatasetId(validQuery)).toBe('hidden-2');
  });

  describe('problems', () => {
    it('accepts a complete key', () => {
      expect(sqlAnswerKeyProblems(validQuery)).toEqual([]);
    });

    it('asks for the schema, the reference and, for data exercises, the verify query', () => {
      expect(sqlAnswerKeyProblems(emptySqlAnswerKey())).toEqual([
        'sqlAuthoring.problems.schema',
        'sqlAuthoring.problems.reference',
      ]);
      expect(sqlAnswerKeyProblems({ ...validQuery, kind: 'DDL' })).toEqual([
        'sqlAuthoring.problems.verifyQuery',
      ]);
    });

    it('rejects repeated or malformed dataset ids and too many datasets', () => {
      const dataset = (id: string): { id: string; seed: string } => ({ id, seed: '' });
      expect(
        sqlAnswerKeyProblems({ ...validQuery, datasets: [dataset('a'), dataset('a')] }),
      ).toContain('sqlAuthoring.problems.datasetId');
      expect(sqlAnswerKeyProblems({ ...validQuery, datasets: [dataset('bad id')] })).toContain(
        'sqlAuthoring.problems.datasetId',
      );
      const many = Array.from({ length: SQL_MAX_DATASETS + 1 }, (_, index) => dataset('d' + index));
      expect(sqlAnswerKeyProblems({ ...validQuery, datasets: many })).toContain(
        'sqlAuthoring.problems.datasetCount',
      );
    });

    it('rejects a tolerance that is not a number of at least zero', () => {
      for (const numericTolerance of ['abc', '-1']) {
        expect(sqlAnswerKeyProblems({ ...validQuery, numericTolerance })).toEqual([
          'sqlAuthoring.problems.tolerance',
        ]);
      }
    });
  });
});
