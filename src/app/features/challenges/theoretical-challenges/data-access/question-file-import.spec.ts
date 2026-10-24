import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { ApiError } from '../../../../core/models/problem-details.model';

import {
  QUESTION_IMPORT_MAX_BYTES,
  WHOLE_ROW_FIELD,
  importFailureOf,
  importFileProblem,
  normalizeImportResult,
  rowReasonKey,
} from './question-file-import.models';

/** A file of the given name and size, without reading anything from disk. */
const fileOf = (name: string, size = 10): File => new File(['x'.repeat(size)], name);

/** The problem+json the theoretical-challenge service answers (`ErrorApi`, HU30). */
const problem = (status: number, detail: string): ApiError =>
  new ApiError(
    {
      type: 'about:blank',
      title: 'Bad Request',
      status,
      detail,
      instance: '/api/theoretical-challenge/items/imports',
      requestId: 'r-1',
    },
    null,
  );

describe('HU108 - question file import rules', () => {
  it('fills every list and count of a truncated response', () => {
    expect(normalizeImportResult(null)).toEqual({
      processedCount: 0,
      addedCount: 0,
      duplicateCount: 0,
      rejectedCount: 0,
      added: [],
      duplicates: [],
      errors: [],
    });
  });

  it('keeps the rule of each rejected row, and names the whole row when no column is given', () => {
    const result = normalizeImportResult({
      errors: [
        {
          rowNumber: 3,
          field: 'correct_option',
          code: 'VALIDATION_REQUIRED',
          params: { rule: 'x.y' },
        },
        { rowNumber: 4, code: 'VALIDATION_INVALID_VALUE', params: {} },
      ],
    });

    expect(result.errors).toEqual([
      { rowNumber: 3, field: 'correct_option', code: 'VALIDATION_REQUIRED', rule: 'x.y' },
      { rowNumber: 4, field: WHOLE_ROW_FIELD, code: 'VALIDATION_INVALID_VALUE', rule: '' },
    ]);
  });

  it.each([
    ['preguntas.csv', 10, undefined],
    ['PREGUNTAS.CSV', 10, undefined],
    ['preguntas.xlsx', 10, 'extension'],
    ['preguntas', 10, 'extension'],
    ['vacio.csv', 0, 'empty'],
    ['grande.csv', QUESTION_IMPORT_MAX_BYTES + 1, 'size'],
    ['justo.csv', QUESTION_IMPORT_MAX_BYTES, undefined],
  ])('checks %s (%i bytes) before sending: %s', (name, size, expected) => {
    expect(importFileProblem(fileOf(name, size))).toBe(expected);
  });

  it.each([
    ['file: item_import.file.empty', 'empty', {}],
    ['file: item_import.format.unsupported; allowed: csv', 'format', { allowed: 'csv' }],
    ['file: item_import.file.too_large; max_bytes: 1048576', 'tooLarge', { max: '1 MB' }],
    ['file: item_import.file.encoding', 'encoding', {}],
    ['file: item_import.file.malformed', 'malformed', {}],
    [
      'file: item_import.header.missing; columns: statement',
      'headerMissing',
      { columns: 'statement' },
    ],
    [
      'file: item_import.header.unknown; columns: enunciado, respuesta',
      'headerUnknown',
      {
        columns: 'enunciado, respuesta',
      },
    ],
    ['file: item_import.too_many_rows; max: 200', 'tooManyRows', { max: '200' }],
    ['cohortId: item.course.not_teacher', 'notTeacher', {}],
  ])('explains the whole-file rejection "%s"', (detail, key, params) => {
    const failure = importFailureOf(problem(400, detail));

    expect(failure.key).toBe(`theoryBankUi.import.failure.${key}`);
    expect(failure.params).toMatchObject(params);
  });

  it('explains the 413 of the edge nginx, whose HTML body never becomes an ApiError', () => {
    const nginx = new HttpErrorResponse({ status: 413, error: '<html>413</html>' });

    expect(importFailureOf(nginx)).toEqual({
      key: 'theoryBankUi.import.failure.tooLarge',
      params: { max: '1 MB' },
    });
  });

  it('tells a network failure and an unavailable course apart from an unknown error', () => {
    expect(importFailureOf(new HttpErrorResponse({ status: 0 })).key).toBe(
      'theoryBankUi.import.failure.network',
    );
    expect(importFailureOf(problem(503, 'Cursos no responde')).key).toBe(
      'theoryBankUi.import.failure.coursesUnavailable',
    );
    expect(importFailureOf(problem(403, 'sin permiso')).key).toBe(
      'theoryBankUi.import.failure.notTeacher',
    );
    expect(importFailureOf(new Error('boom')).key).toBe('theoryBankUi.import.failure.unexpected');
  });

  it('explains a row with the editor text of its rule, or a generic text for an unknown rule', () => {
    const known = new Set(['theoryBank.errors.item.statement.required']);
    const has = (key: string): boolean => known.has(key);

    expect(rowReasonKey('item.statement.required', has)).toBe(
      'theoryBank.errors.item.statement.required',
    );
    expect(rowReasonKey('item.option_id.reused', has)).toBe(
      'theoryBankUi.import.result.unknownReason',
    );
    expect(rowReasonKey('', has)).toBe('theoryBankUi.import.result.unknownReason');
  });
});
