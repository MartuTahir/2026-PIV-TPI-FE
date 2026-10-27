import { describe, expect, it } from 'vitest';

import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';

import { spanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';

import {
  compositionFailureKey,
  WriteHttpError,
  WriteHttpErrorDetails,
  WriteHttpResponseError,
  describeWriteHttpError,
  describeWriteHttpResponseError,
  toWriteHttpError,
  writeHttpFailure,
} from './write-http-error';

/**
 * Unit tests of the shared mapping between a failed write request and the feature's HTTP errors:
 * problem details (via `ApiError` or a raw `HttpErrorResponse`) and the user-facing messages.
 */
const problem = (overrides: Partial<ProblemDetails> = {}): ProblemDetails => ({
  type: 'https://tpi.utn.frc/errors/rate-limited',
  title: 'Too Many Requests',
  status: 429,
  detail: 'Too many pairing codes',
  instance: '/assessment/attempts/1/pairing-codes',
  requestId: 'req-1',
  ...overrides,
});

const details = (overrides: Partial<WriteHttpErrorDetails> = {}): WriteHttpErrorDetails => ({
  type: undefined,
  title: undefined,
  detail: undefined,
  retryAfter: undefined,
  ...overrides,
});

const errorFrom = (
  status: number,
  message: string,
  problemDetails?: WriteHttpErrorDetails,
): WriteHttpError => new WriteHttpError(status, message, problemDetails);

describe('writeHttpFailure', () => {
  it('reads the status and the problem details of an ApiError', () => {
    const failure = writeHttpFailure(new ApiError(problem(), 'too-many-attempts'));

    expect(failure).toEqual({
      status: 429,
      details: {
        type: 'https://tpi.utn.frc/errors/rate-limited',
        title: 'Too Many Requests',
        detail: 'Too many pairing codes',
        retryAfter: undefined,
      },
    });
  });

  it('turns retryAfterSeconds into the string the message expects', () => {
    const failure = writeHttpFailure(new ApiError(problem({ retryAfterSeconds: 120 }), null));

    expect(failure?.details.retryAfter).toBe('120');
  });

  it('reads type, title, detail and Retry-After from an HttpErrorResponse record body', () => {
    const failure = writeHttpFailure(
      new HttpErrorResponse({
        status: 403,
        error: {
          type: 'https://tpi.utn.frc/errors/access-denied',
          title: 'Forbidden',
          detail: 'No access',
        },
        headers: new HttpHeaders({ 'Retry-After': '30' }),
      }),
    );

    expect(failure).toEqual({
      status: 403,
      details: {
        type: 'https://tpi.utn.frc/errors/access-denied',
        title: 'Forbidden',
        detail: 'No access',
        retryAfter: '30',
      },
    });
  });

  it('upgrades a plain string body to a trimmed detail', () => {
    const failure = writeHttpFailure(
      new HttpErrorResponse({ status: 502, error: '  Bad Gateway  ' }),
    );

    expect(failure).toEqual({
      status: 502,
      details: { type: undefined, title: undefined, detail: 'Bad Gateway', retryAfter: undefined },
    });
  });

  it('reports no detail for a blank string body', () => {
    const failure = writeHttpFailure(new HttpErrorResponse({ status: 502, error: '   ' }));

    expect(failure?.details.detail).toBeUndefined();
  });

  it('returns undefined for a non-HTTP rejection', () => {
    expect(writeHttpFailure(new Error('boom'))).toBeUndefined();
  });
});

describe('toWriteHttpError', () => {
  it('returns an existing WriteHttpResponseError untouched', () => {
    const responseError = new WriteHttpResponseError('empty-body', 'POST /x');

    expect(toWriteHttpError(responseError, 'POST /x', errorFrom)).toBe(responseError);
  });

  it('turns a 2xx response with a broken body into invalid-json', () => {
    const error = toWriteHttpError(
      new HttpErrorResponse({ status: 200, error: null }),
      'POST /x',
      errorFrom,
    );

    expect(error).toBeInstanceOf(WriteHttpResponseError);
    expect((error as WriteHttpResponseError).reason).toBe('invalid-json');
  });

  it('maps a non-HTTP rejection to status 0 with a generic message', () => {
    const error = toWriteHttpError(new Error('boom'), 'POST /x', errorFrom) as WriteHttpError;

    expect(error).toBeInstanceOf(WriteHttpError);
    expect(error.status).toBe(0);
    expect(error.message).toBe('POST /x failed');
  });

  it('prefers detail, then title, then the HTTP fallback for the message', () => {
    const withDetail = toWriteHttpError(
      new HttpErrorResponse({ status: 403, error: { detail: 'No access', title: 'Forbidden' } }),
      'POST /x',
      errorFrom,
    );
    expect(withDetail.message).toBe('No access');

    const withTitleOnly = toWriteHttpError(
      new HttpErrorResponse({ status: 403, error: { title: 'Forbidden' } }),
      'POST /x',
      errorFrom,
    );
    expect(withTitleOnly.message).toBe('Forbidden');

    const withNeither = toWriteHttpError(
      new HttpErrorResponse({ status: 500, error: null }),
      'POST /x',
      errorFrom,
    );
    expect(withNeither.message).toBe('POST /x failed (HTTP 500)');
  });

  it('passes the mapped details to the concrete error constructor', () => {
    const error = toWriteHttpError(
      new HttpErrorResponse({
        status: 429,
        error: { type: 'problem-type', title: 'Title', detail: 'Detail' },
        headers: new HttpHeaders({ 'Retry-After': '60' }),
      }),
      'POST /x',
      errorFrom,
    ) as WriteHttpError;

    expect(error.status).toBe(429);
    expect(error.type).toBe('problem-type');
    expect(error.title).toBe('Title');
    expect(error.detail).toBe('Detail');
    expect(error.retryAfter).toBe('60');
  });
});

describe('describeWriteHttpError', () => {
  const i18n = spanishI18n();

  it.each([
    [
      'FRONTEND_KIND_UNKNOWN',
      'El frontend elegido no está disponible. Recargá la página y elegí una opción del listado.',
    ],
    [
      'FRONTEND_KIND_REQUIRES_JAVA',
      'El frontend elegido solo se puede usar con desafíos Java. Elegí Java o «Sin frontend».',
    ],
  ])('uses the central dictionary for %s without exposing backend text', (code, expected) => {
    const error = new WriteHttpError(
      400,
      'raw frontend message',
      details({
        code,
        title: 'raw title',
        detail: 'private backend details',
      }),
    );
    expect(describeWriteHttpError(i18n, error, 'Crear')).toBe(expected);
  });

  it('does not infer a frontend rejection from raw backend text', () => {
    const error = new WriteHttpError(
      400,
      'frontend failure',
      details({
        code: 'UNRECOGNIZED_CODE',
        detail: 'frontend configuration failed',
      }),
    );
    const message = describeWriteHttpError(i18n, error, 'Crear');
    expect(message).not.toContain('solo se puede usar');
    expect(message).not.toContain('frontend configuration failed');
  });

  it('returns undefined for a non WriteHttpError', () => {
    expect(describeWriteHttpError(i18n, new Error('boom'), 'Guardar')).toBeUndefined();
  });

  it('never renders the backend title or detail, only action and status (UUID-012)', () => {
    const withBackendText = describeWriteHttpError(
      i18n,
      new WriteHttpError(400, 'msg', details({ title: 'Titulo', detail: 'Detalle' })),
      'Guardar',
    );
    const withoutBackendText = describeWriteHttpError(
      i18n,
      new WriteHttpError(400, 'msg', details()),
      'Guardar',
    );

    expect(withBackendText).toContain('Guardar falló (HTTP 400).');
    expect(withBackendText).not.toContain('Titulo');
    expect(withBackendText).not.toContain('Detalle');
    // The copy does not depend on what the backend chose to write.
    expect(withBackendText).toBe(withoutBackendText);
  });

  it('states a server failure from the status alone', () => {
    const message = describeWriteHttpError(
      i18n,
      new WriteHttpError(500, 'msg', details()),
      'Guardar',
    );

    expect(message).toContain('Guardar falló (HTTP 500).');
  });

  it('appends the problem type and the retry wait when present', () => {
    const message = describeWriteHttpError(
      i18n,
      new WriteHttpError(
        429,
        'msg',
        details({ type: 'https://tpi.utn.frc/errors/rate-limited', retryAfter: '60' }),
      ),
      'Pedir un codigo',
    );

    expect(message).toContain('https://tpi.utn.frc/errors/rate-limited');
    expect(message).toContain('60');
  });
});

describe('describeWriteHttpResponseError', () => {
  const i18n = spanishI18n();

  it('returns undefined for a non WriteHttpResponseError', () => {
    expect(
      describeWriteHttpResponseError(i18n, new WriteHttpError(500, 'x'), 'Guardar'),
    ).toBeUndefined();
  });

  it('explains an empty body with the action', () => {
    const message = describeWriteHttpResponseError(
      i18n,
      new WriteHttpResponseError('empty-body', 'POST /x'),
      'crear el desafio',
    );

    expect(message).toContain('crear el desafio');
  });

  it('explains an invalid body with the action', () => {
    const message = describeWriteHttpResponseError(
      i18n,
      new WriteHttpResponseError('invalid-json', 'POST /x'),
      'crear el desafio',
    );

    expect(message).toContain('crear el desafio');
  });
});

describe('compositionFailureKey', () => {
  it.each([
    ['technology-selection-unresolved', 'unresolved'],
    ['TECHNOLOGY_SELECTION_INCONSISTENT', 'inconsistent'],
    ['https://errors.example/composition-conflict', 'conflict'],
    ['composition-version-unsupported', 'versionUnsupported'],
    ['execution-function-required', 'functionRequired'],
  ])('maps %s to its own text', (code, slug) => {
    const key = compositionFailureKey(code);
    expect(key).toBe(`technologySelector.failure.${slug}`);
    expect(spanishI18n().has(key ?? '')).toBe(true);
  });

  it('leaves every other failure to the caller', () => {
    expect(compositionFailureKey(undefined)).toBeUndefined();
    expect(compositionFailureKey('practical-language-unsupported')).toBeUndefined();
  });
});
