import { HttpErrorResponse } from '@angular/common/http';

import { englishI18n, spanishI18n } from '../../../core/i18n/i18n-testing';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';

import {
  GOLDEN_SET_API_BASE,
  describeCalibrationError,
  flattenFreeObject,
  isMissingProfile,
  keepWireCase,
} from './calibration-facade';

describe('GOLDEN_SET_API_BASE', () => {
  it('is the institutional calibration of llm-service, through the Gateway', () => {
    expect(GOLDEN_SET_API_BASE).toBe('/llm/admin/institutional-calibration');
  });
});

describe('isMissingProfile', () => {
  it('is true only for the 409 llm-service answers while there is no profile', () => {
    expect(isMissingProfile(new HttpErrorResponse({ status: 409 }))).toBe(true);
    expect(isMissingProfile(new HttpErrorResponse({ status: 500 }))).toBe(false);
    expect(isMissingProfile(new Error('boom'))).toBe(false);
  });
});

describe('keepWireCase', () => {
  it('asks the case converter to leave the answer as T07 sent it', () => {
    expect(keepWireCase().get(SKIP_CASE_CONVERSION)).toBe(true);
  });
});

describe('flattenFreeObject', () => {
  it('returns no fields for an answer that is not an object', () => {
    expect(flattenFreeObject(undefined)).toEqual([]);
    expect(flattenFreeObject(null)).toEqual([]);
    expect(flattenFreeObject('profile')).toEqual([]);
    expect(flattenFreeObject(['a', 'b'])).toEqual([]);
  });

  it('returns no fields for an empty object', () => {
    expect(flattenFreeObject({})).toEqual([]);
  });

  it('turns every scalar field into a field, as text, in the order T07 sends them', () => {
    expect(flattenFreeObject({ goldenSetVersionId: 'g-1', cases: 12, active: true })).toEqual([
      { key: 'goldenSetVersionId', value: 'g-1' },
      { key: 'cases', value: '12' },
      { key: 'active', value: 'true' },
    ]);
  });

  it('shows a dash for a field that T07 sends empty', () => {
    expect(flattenFreeObject({ rubricVersionId: null })).toEqual([
      { key: 'rubricVersionId', value: '—' },
    ]);
  });

  it('flattens a nested object with a dotted key, so no field is hidden', () => {
    expect(flattenFreeObject({ extra: { kept: true, deep: { count: 3 } } })).toEqual([
      { key: 'extra.kept', value: 'true' },
      { key: 'extra.deep.count', value: '3' },
    ]);
  });

  it('joins a list of scalars and writes any other list as JSON', () => {
    expect(flattenFreeObject({ tags: ['a', 'b'], cases: [{ id: 1 }] })).toEqual([
      { key: 'tags', value: 'a, b' },
      { key: 'cases', value: '[{"id":1}]' },
    ]);
  });

  it('shows a dash for an empty list and for an object with no fields', () => {
    expect(flattenFreeObject({ tags: [], extra: {} })).toEqual([
      { key: 'tags', value: '—' },
      { key: 'extra', value: '—' },
    ]);
  });
});

describe('describeCalibrationError', () => {
  const i18n = spanishI18n();

  function http(status: number, body?: unknown): HttpErrorResponse {
    return new HttpErrorResponse({ status, error: body });
  }

  it('uses the safe evaluation fallback for a provider failure', () => {
    const notice = describeCalibrationError(
      http(503, { detail: 'SQL secret: evaluator policy lookup failed' }),
      i18n,
    );

    expect(notice.expected).toBe(true);
    expect(notice.message).toBe(
      'No se pudo completar la calibración. El evaluador no respondió como se esperaba. Reintentá más tarde.',
    );
    expect(notice.detail).toBeNull();
  });

  it('has no detail for a 503 that carries no text', () => {
    expect(describeCalibrationError(http(503), i18n).detail).toBeNull();
    expect(describeCalibrationError(http(503, { message: '   ' }), i18n).detail).toBeNull();
  });

  it('uses the safe evaluation fallback when the request gets no answer', () => {
    const notice = describeCalibrationError(http(0, { message: 'worker secret' }), i18n);

    expect(notice.expected).toBe(false);
    expect(notice.message).toBe(
      'No se pudo completar la calibración. El evaluador no respondió como se esperaba. Reintentá más tarde.',
    );
    expect(notice.detail).toBeNull();
  });

  it('does not expose the problem detail for an unexpected failure', () => {
    const notice = describeCalibrationError(
      http(409, { detail: 'Choose candidate; internal token=secret', message: 'x' }),
      i18n,
    );

    expect(notice.expected).toBe(false);
    expect(notice.message).toBe(
      'No se pudo completar la calibración. El evaluador no respondió como se esperaba. Reintentá más tarde.',
    );
    expect(notice.detail).toBeNull();
  });

  it('uses the same safe evaluation fallback for server errors', () => {
    const expectedSpanish = i18n.t('admin.calibration.errors.evaluationFailed');
    const expectedEnglish = englishI18n().t('admin.calibration.errors.evaluationFailed');

    expect(
      describeCalibrationError(http(500, { message: 'database password leaked' }), i18n).message,
    ).toBe(expectedSpanish);
    expect(
      describeCalibrationError(http(500, { detail: 'worker internals' }), englishI18n()).message,
    ).toBe(expectedEnglish);
  });

  it('never shows an id that llm-service put in its text', () => {
    const uuid = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
    const expected = i18n.t('admin.calibration.errors.evaluationFailed');

    for (const status of [409, 500, 503]) {
      const notice = describeCalibrationError(
        http(status, { detail: 'Run ' + uuid + ' failed' }),
        i18n,
      );

      expect(notice.message).toBe(expected);
      expect(notice.message).not.toContain(uuid);
      expect(notice.detail).toBeNull();
    }
  });

  it('uses the evaluation fallback instead of backend messages or status text', () => {
    const expected = i18n.t('admin.calibration.errors.evaluationFailed');

    expect(describeCalibrationError(http(500, { message: 'Backend message' }), i18n).message).toBe(
      expected,
    );
    expect(describeCalibrationError(http(500), i18n).message).toBe(expected);
  });

  it('hides JavaScript exception messages behind the localized preparation fallback', () => {
    const expectedSpanish =
      'Ocurrió un error al preparar la solicitud de calibración. Recargá la página e intentá de nuevo.';
    const expectedEnglish =
      'An error occurred while preparing the calibration request. Reload the page and try again.';

    expect(
      describeCalibrationError(new Error('Cannot read properties of undefined'), i18n).message,
    ).toBe(expectedSpanish);
    expect(describeCalibrationError(new TypeError('secret internals'), i18n).message).toBe(
      expectedSpanish,
    );
    expect(
      describeCalibrationError(new Error('Cannot read properties of undefined'), englishI18n())
        .message,
    ).toBe(expectedEnglish);
    expect(describeCalibrationError('raro', i18n).message).toBe('La solicitud falló.');
  });
});
