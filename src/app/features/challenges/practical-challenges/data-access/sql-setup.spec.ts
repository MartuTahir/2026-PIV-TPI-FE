import { describe, expect, it } from 'vitest';

import { SqlAnswerKeyDraft, emptySqlAnswerKey } from './sql-answer-key';
import {
  SQL_TITLE_MAX_LENGTH,
  answerKeyProblemOf,
  sqlRunInputsDiffer,
  sqlSetupProblems,
} from './sql-setup';

const complete: SqlAnswerKeyDraft = {
  ...emptySqlAnswerKey(),
  schema: 'CREATE TABLE a (id INT);',
  datasets: [{ id: 'visible', seed: 'INSERT INTO a VALUES (1);' }],
  reference: 'SELECT id FROM a',
};

describe('sqlSetupProblems', () => {
  it('finds nothing in a complete setup', () => {
    expect(sqlSetupProblems('Clientes', 'Listá los clientes', complete)).toEqual([]);
  });

  it('ties every problem to its step and field, in the order of the wizard', () => {
    const problems = sqlSetupProblems(' ', '', { ...emptySqlAnswerKey(), kind: 'DML' });

    expect(problems.map(problem => [problem.step, problem.field])).toEqual([
      ['statement', 'title'],
      ['statement', 'statement'],
      ['data', 'schema'],
      ['grading', 'reference'],
      ['grading', 'verifyQuery'],
    ]);
    expect(problems[0].messageKey).toBe('sqlSetup.errors.title');
  });

  it('caps the name at the length the engine accepts', () => {
    const [problem] = sqlSetupProblems('x'.repeat(SQL_TITLE_MAX_LENGTH + 1), 'Consigna', complete);

    expect(problem).toMatchObject({
      field: 'title',
      messageKey: 'sqlSetup.errors.titleTooLong',
      params: { max: SQL_TITLE_MAX_LENGTH },
    });
  });

  it('sends dataset and tolerance problems to their own fields', () => {
    const problems = sqlSetupProblems('Clientes', 'Consigna', {
      ...complete,
      datasets: [...complete.datasets, { id: 'visible', seed: '' }],
      numericTolerance: '-1',
    });

    expect(problems.map(problem => problem.field)).toEqual(['datasets', 'tolerance']);
  });
});

describe('sqlRunInputsDiffer', () => {
  it('ignores the comparison rules, which do not change what the reference returns', () => {
    expect(
      sqlRunInputsDiffer(complete, { ...complete, ordered: true, columnNames: 'IGNORE' }),
    ).toBe(false);
  });

  it('sees a change of schema, data, solution or kind', () => {
    expect(sqlRunInputsDiffer(complete, { ...complete, schema: 'CREATE TABLE b (id INT);' })).toBe(
      true,
    );
    expect(
      sqlRunInputsDiffer(complete, { ...complete, datasets: [{ id: 'visible', seed: '' }] }),
    ).toBe(true);
    expect(sqlRunInputsDiffer(complete, { ...complete, reference: 'SELECT 1' })).toBe(true);
    expect(sqlRunInputsDiffer(complete, { ...complete, kind: 'DDL' })).toBe(true);
  });

  it('only counts the verification query for the kinds that use it', () => {
    expect(sqlRunInputsDiffer(complete, { ...complete, verifyQuery: 'SELECT 1' })).toBe(false);
    const dml = { ...complete, kind: 'DML' as const };
    expect(sqlRunInputsDiffer(dml, { ...dml, verifyQuery: 'SELECT 1' })).toBe(true);
  });
});

describe('answerKeyProblemOf', () => {
  it('returns what the server found running the key', () => {
    expect(answerKeyProblemOf(['consigna.md', 'tests/answer-key.yml: bad column'])).toBe(
      'bad column',
    );
  });

  it('returns an empty text when the key is missing and nothing when it passed', () => {
    expect(answerKeyProblemOf(['tests/answer-key.yml'])).toBe('');
    expect(answerKeyProblemOf(['consigna.md'])).toBeUndefined();
  });
});
