import { HttpErrorResponse } from '@angular/common/http';

import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';

import {
  GOLDEN_SET_API_BASE,
  describeCalibrationError,
  flattenFreeObject,
  keepWireCase,
} from './calibration-facade';

describe('GOLDEN_SET_API_BASE', () => {
  it('is the base of the golden set facade of the Backoffice', () => {
    expect(GOLDEN_SET_API_BASE).toBe('/backoffice/llm/golden-set');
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
  function http(status: number, body?: unknown): HttpErrorResponse {
    return new HttpErrorResponse({ status, error: body });
  }

  it('treats a 503 as the expected state while T07 is not active, with the detail of the Backoffice', () => {
    const notice = describeCalibrationError(
      http(503, { message: 'The LLM service (T07) client is not configured' }),
    );

    expect(notice.expected).toBe(true);
    expect(notice.message).toBe('La integración con T07 no está activa o T07 no responde.');
    expect(notice.detail).toBe('The LLM service (T07) client is not configured');
  });

  it('has no detail for a 503 that carries no message', () => {
    expect(describeCalibrationError(http(503)).detail).toBeNull();
    expect(describeCalibrationError(http(503, { message: '   ' })).detail).toBeNull();
  });

  it('says a 502 is not only the credentials: T07 may also have answered something unexpected', () => {
    const notice = describeCalibrationError(
      http(502, { message: 'T07 answered an unreadable profile' }),
    );

    expect(notice.expected).toBe(false);
    expect(notice.message).toBe('T07 rechazó al Backoffice o respondió algo inesperado.');
    expect(notice.detail).toBe('T07 answered an unreadable profile');
  });

  it('tells the ADMIN there is no connection when the request got no answer (status 0)', () => {
    const notice = describeCalibrationError(http(0));

    expect(notice.expected).toBe(false);
    expect(notice.message).toBe(
      'No hay conexión con el Backoffice. Revisá tu red e intentá de nuevo.',
    );
    expect(notice.detail).toBeNull();
  });

  it('shows the message of the ErrorApi for any other failure', () => {
    const notice = describeCalibrationError(http(500, { message: 'Algo falló en el servidor' }));

    expect(notice.expected).toBe(false);
    expect(notice.message).toBe('Algo falló en el servidor');
    expect(notice.detail).toBeNull();
  });

  it('prefers the detail of a problem+json to its message', () => {
    const notice = describeCalibrationError(http(400, { detail: 'Detalle', message: 'Mensaje' }));

    expect(notice.message).toBe('Detalle');
  });

  it('falls back to the status when the failure carries no message', () => {
    expect(describeCalibrationError(http(500)).message).toBe('La solicitud falló (500).');
  });

  it('uses the message of a plain error and a neutral text for anything else', () => {
    expect(describeCalibrationError(new Error('boom')).message).toBe('boom');
    expect(describeCalibrationError('raro').message).toBe('La solicitud falló.');
  });
});
