import { describe, expect, it } from 'vitest';

import { I18nPort } from '../../../../../../core/i18n';

import { ServerFieldError } from './grading-validation.models';
import {
  KNOWN_SERVER_RULES,
  serverErrorKey,
  serverErrorParams,
  serverErrorsText,
} from './server-error-text';

describe('server-error-text', () => {
  it('includes ID_RETIRED in KNOWN_SERVER_RULES', () => {
    expect(KNOWN_SERVER_RULES).toContain('ID_RETIRED');
  });

  it('maps ID_RETIRED to grading.errors.ID_RETIRED', () => {
    const error: ServerFieldError = {
      field: 'suites[0].id',
      rule: 'ID_RETIRED',
      params: {},
      target: { kind: 'card', cardUid: 'uid-1', field: 'id' },
    };

    expect(serverErrorKey(error)).toBe('grading.errors.ID_RETIRED');
  });

  it('extracts params for ID_RETIRED error', () => {
    const error: ServerFieldError = {
      field: 'suites[0].id',
      rule: 'ID_RETIRED',
      params: {},
      target: { kind: 'card', cardUid: 'uid-1', field: 'id' },
    };

    expect(serverErrorParams(error)).toEqual({
      max: '—',
      min: '—',
      expected: '—',
      actual: '—',
      allowed: '—',
      supported: '—',
      otherSuiteIndex: '—',
    });
  });

  it('translates ID_RETIRED error message through I18nPort', () => {
    const error: ServerFieldError = {
      field: 'suites[0].id',
      rule: 'ID_RETIRED',
      params: {},
      target: { kind: 'card', cardUid: 'uid-1', field: 'id' },
    };

    const fakeI18n: I18nPort = {
      t: (key: string) =>
        key === 'grading.errors.ID_RETIRED'
          ? 'Ese id lo usó una prueba eliminada y no se puede reutilizar.'
          : key,
    } as unknown as I18nPort;

    expect(serverErrorsText(fakeI18n, [error])).toBe(
      'Ese id lo usó una prueba eliminada y no se puede reutilizar.',
    );
  });

  it('includes LIMIT_BELOW_MINIMUM in KNOWN_SERVER_RULES and maps it to its own text', () => {
    const error: ServerFieldError = {
      field: 'limits.timeoutSec',
      rule: 'LIMIT_BELOW_MINIMUM',
      params: { min: 30 },
      target: { kind: 'execution', field: 'timeoutSec' },
    };

    expect(KNOWN_SERVER_RULES).toContain('LIMIT_BELOW_MINIMUM');
    expect(serverErrorKey(error)).toBe('grading.errors.LIMIT_BELOW_MINIMUM');
    expect(serverErrorParams(error)['min']).toBe(30);
  });
});
