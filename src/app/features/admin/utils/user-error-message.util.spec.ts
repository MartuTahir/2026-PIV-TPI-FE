import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { ApiError, ProblemDetails } from '../../../core/models/problem-details.model';
import { userErrorMessage } from './user-error-message.util';

const LEAKY_DETAIL = 'Trigger 3fa85f64-5717-4562-b3fc-2c963f66afa6 not found in table triggers';

function problem(status: number): ProblemDetails {
  return {
    type: 'about:blank',
    title: 'Internal',
    status,
    detail: LEAKY_DETAIL,
    instance: '/x',
    requestId: 'req-1',
    errors: [],
  };
}

describe('userErrorMessage', () => {
  it('never shows the detail the backend sent', () => {
    const message = userErrorMessage(new ApiError(problem(500), null), 'No se pudo guardar.');

    expect(message).not.toContain('3fa85f64');
    expect(message).not.toContain(LEAKY_DETAIL);
  });

  it('says what the status means', () => {
    expect(userErrorMessage(new ApiError(problem(403), null), 'x')).toContain('permisos');
    expect(userErrorMessage(new ApiError(problem(404), null), 'x')).toContain('No encontramos');
    expect(userErrorMessage(new ApiError(problem(503), null), 'x')).toContain('servidor');
  });

  it('reads the status of an HttpErrorResponse and of a bare object', () => {
    expect(userErrorMessage(new HttpErrorResponse({ status: 0 }), 'x')).toContain('conectarnos');
    expect(userErrorMessage({ status: 409 }, 'x')).toContain('al mismo tiempo');
  });

  it('keeps the agreed message of a catalogued error type', () => {
    const error = new ApiError(problem(403), 'access-denied');

    expect(userErrorMessage(error, 'x')).toBe(error.message);
    expect(error.message).not.toContain(LEAKY_DETAIL);
  });

  it('lets a screen override the text of a status', () => {
    expect(userErrorMessage({ status: 409 }, 'x', { 409: 'Ya existe un disparador así.' })).toBe(
      'Ya existe un disparador así.',
    );
  });

  it('falls back to the text of the action when the status says nothing', () => {
    expect(userErrorMessage(new Error(LEAKY_DETAIL), 'No se pudo guardar.')).toBe(
      'No se pudo guardar.',
    );
    expect(userErrorMessage(undefined, 'No se pudo guardar.')).toBe('No se pudo guardar.');
  });
});
