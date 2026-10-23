import { HttpErrorResponse } from '@angular/common/http';

import { englishI18n, spanishI18n } from '../../../core/i18n/i18n-testing';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { ApiError, ProblemDetails } from '../../../core/models/problem-details.model';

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

  it('recognizes a 409 after the interceptor wraps it as ApiError', () => {
    const problem: ProblemDetails = {
      type: 'https://api.example/errors/profile-not-configured',
      title: 'Conflict',
      status: 409,
      detail: 'internal profile diagnostics',
      instance: '/llm/admin/institutional-calibration/profile',
      requestId: 'req-409',
    };

    expect(isMissingProfile(new ApiError(problem, null))).toBe(true);
    expect(isMissingProfile(new ApiError({ ...problem, status: 500 }, null))).toBe(false);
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

  it('uses a localized load fallback for profile, list and detail read failures', () => {
    const expectedSpanish = i18n.t('admin.calibration.errors.loadFailed');
    const expectedEnglish = englishI18n().t('admin.calibration.errors.loadFailed');

    expect(
      describeCalibrationError(http(500, { detail: 'SQL secret' }), i18n, 'load').message,
    ).toBe(expectedSpanish);
    expect(describeCalibrationError(new Error('database secret'), i18n, 'load').message).toBe(
      expectedSpanish,
    );
    expect(
      describeCalibrationError(http(0, { message: 'network internals' }), englishI18n(), 'load')
        .message,
    ).toBe(expectedEnglish);
    expect(describeCalibrationError('unexpected internal value', i18n, 'load').message).toBe(
      expectedSpanish,
    );
    const runId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
    const conflict = describeCalibrationError(
      http(409, { detail: `Run ${runId} failed` }),
      i18n,
      'load',
    );

    expect(conflict.message).toBe(expectedSpanish);
    expect(conflict.message).not.toContain(runId);
  });

  it('uses the preparation fallback only for preparation errors', () => {
    const expectedSpanish = i18n.t('admin.calibration.errors.prepareFailed');
    const expectedEnglish = englishI18n().t('admin.calibration.errors.prepareFailed');

    expect(
      describeCalibrationError(new Error('Cannot read properties of undefined'), i18n, 'prepare')
        .message,
    ).toBe(expectedSpanish);
    expect(
      describeCalibrationError('unknown preparation error', englishI18n(), 'prepare').message,
    ).toBe(expectedEnglish);
  });

  it('uses the evaluation fallback only for evaluation errors', () => {
    const expectedSpanish = i18n.t('admin.calibration.errors.evaluationFailed');
    const expectedEnglish = englishI18n().t('admin.calibration.errors.evaluationFailed');

    expect(
      describeCalibrationError(http(500, { detail: 'worker password' }), i18n, 'evaluate').message,
    ).toBe(expectedSpanish);
    expect(
      describeCalibrationError(http(0, { message: 'network details' }), englishI18n(), 'evaluate')
        .message,
    ).toBe(expectedEnglish);
    expect(describeCalibrationError(new Error('secret internals'), i18n, 'evaluate').message).toBe(
      expectedSpanish,
    );
  });

  it('preserves the expected unavailable domain state and uses operation-specific copy', () => {
    const cases = [
      { context: 'load', key: 'admin.calibration.errors.loadFailed' },
      { context: 'prepare', key: 'admin.calibration.errors.prepareFailed' },
      { context: 'evaluate', key: 'admin.calibration.errors.evaluationFailed' },
      { context: 'start', key: 'admin.calibration.runs.startFailed' },
    ] as const;

    for (const { context, key } of cases) {
      const notice = describeCalibrationError(
        http(503, { detail: 'provider policy secret' }),
        i18n,
        context,
      );

      expect(notice.message).toBe(i18n.t(key));
      expect(notice.expected).toBe(true);
      expect(notice.detail).toBeNull();
      expect(notice.message).not.toContain('provider policy secret');
    }
  });

  it('preserves the expected unavailable state when the interceptor wraps a ProblemDetails 503', () => {
    const problem: ProblemDetails = {
      type: 'https://api.example/errors/provider-unavailable',
      title: 'Service unavailable',
      status: 503,
      detail: 'SECRET: evaluator and budget diagnostics',
      instance: '/llm/admin/institutional-calibration/runs',
      requestId: 'req-1',
    };

    const notice = describeCalibrationError(new ApiError(problem, null), i18n, 'start');

    expect(notice.message).toBe(i18n.t('admin.calibration.runs.startFailed'));
    expect(notice.expected).toBe(true);
    expect(notice.detail).toBeNull();
    expect(notice.message).not.toContain('SECRET');
  });

  it('does not expose backend details, status text, or JavaScript exception text', () => {
    const messages = [
      describeCalibrationError(http(500, { detail: 'database password' }), i18n, 'load').message,
      describeCalibrationError(http(500), i18n, 'evaluate').message,
      describeCalibrationError(new TypeError('internal token'), i18n, 'prepare').message,
    ];

    expect(messages).toEqual([
      i18n.t('admin.calibration.errors.loadFailed'),
      i18n.t('admin.calibration.errors.evaluationFailed'),
      i18n.t('admin.calibration.errors.prepareFailed'),
    ]);
    expect(messages.join(' ')).not.toContain('database password');
    expect(messages.join(' ')).not.toContain('internal token');
    expect(messages.join(' ')).not.toContain('(500)');
  });
});
