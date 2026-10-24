import { describe, expect, it } from 'vitest';

import { WHOLE_ROW_FIELD, normalizeImportResult } from './question-file-import.models';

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
});
