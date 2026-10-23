import { HttpErrorResponse } from '@angular/common/http';

import { spanishI18n } from '../../../core/i18n/i18n-testing';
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

  it('also reads the problem the auth interceptor turns the 409 into', () => {
    const notConfigured = new ApiError(
      {
        type: 'about:blank',
        status: 409,
        code: 'LLM_INSTITUTIONAL_PROFILE_NOT_CONFIGURED',
      } as ProblemDetails,
      null,
    );
    expect(isMissingProfile(notConfigured)).toBe(true);
    expect(
      isMissingProfile(new ApiError({ type: 'about:blank', status: 500 } as ProblemDetails, null)),
    ).toBe(false);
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

  it('treats a 503 as an expected state, with the detail llm-service sent', () => {
    const notice = describeCalibrationError(
      http(503, { detail: 'No hay política de presupuesto para EVALUATOR' }),
      i18n,
    );

    expect(notice.expected).toBe(true);
    expect(notice.message).toBe(
      'La calibración no está disponible ahora: falta la política de presupuesto del evaluador o el proveedor no responde.',
    );
    expect(notice.detail).toBe('No hay política de presupuesto para EVALUATOR');
  });

  it('has no detail for a 503 that carries no text', () => {
    expect(describeCalibrationError(http(503), i18n).detail).toBeNull();
    expect(describeCalibrationError(http(503, { message: '   ' }), i18n).detail).toBeNull();
  });

  it('tells the ADMIN there is no connection when the request got no answer (status 0)', () => {
    const notice = describeCalibrationError(http(0), i18n);

    expect(notice.expected).toBe(false);
    expect(notice.message).toBe(
      'No hay conexión con el servidor. Revisá tu red e intentá de nuevo.',
    );
    expect(notice.detail).toBeNull();
  });

  it('shows the detail of the RFC 7807 problem for any other failure', () => {
    const notice = describeCalibrationError(
      http(409, { detail: 'Seleccione un modelo candidato para calibrar', message: 'x' }),
      i18n,
    );

    expect(notice.expected).toBe(false);
    expect(notice.message).toBe('Seleccione un modelo candidato para calibrar');
    expect(notice.detail).toBeNull();
  });

  it('never shows an id that llm-service put in its text', () => {
    const uuid = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

    expect(
      describeCalibrationError(http(503, { detail: `Run ${uuid} has no budget` }), i18n).detail,
    ).toBe('Run has no budget');
    expect(
      describeCalibrationError(http(409, { detail: `Run ${uuid} already running` }), i18n).message,
    ).toBe('Run already running');
    expect(describeCalibrationError(http(500, { detail: uuid }), i18n).message).toBe(
      'La solicitud falló (500).',
    );
  });

  it('falls back to the message, and then to the status', () => {
    expect(describeCalibrationError(http(500, { message: 'Algo falló' }), i18n).message).toBe(
      'Algo falló',
    );
    expect(describeCalibrationError(http(500), i18n).message).toBe('La solicitud falló (500).');
  });

  it('uses the message of a plain error and a neutral text for anything else', () => {
    expect(describeCalibrationError(new Error('boom'), i18n).message).toBe('boom');
    expect(describeCalibrationError('raro', i18n).message).toBe('La solicitud falló.');
  });
});
