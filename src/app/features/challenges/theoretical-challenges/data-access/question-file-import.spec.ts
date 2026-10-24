import { describe, expect, it } from 'vitest';

import {
  QUESTION_IMPORT_MAX_BYTES,
  WHOLE_ROW_FIELD,
  importFileProblem,
  normalizeImportResult,
} from './question-file-import.models';

/** A file of the given name and size, without reading anything from disk. */
const fileOf = (name: string, size = 10): File => new File(['x'.repeat(size)], name);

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
});
