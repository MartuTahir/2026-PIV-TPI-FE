import { HttpErrorResponse } from '@angular/common/http';

import { purchaseErrorMessage, shouldReuseIdempotencyKey } from './orders.errors';

function httpError(status: number, body: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body, statusText: 'Error' });
}

const CONNECTION_MESSAGE = 'No pudimos conectar con el mercado. Probá de nuevo en unos segundos.';
const GENERIC_MESSAGE = 'No pudimos procesar la compra.';

describe('purchaseErrorMessage', () => {
  it('reports a connection problem when the request never reached the server (status 0)', () => {
    expect(purchaseErrorMessage(httpError(0))).toBe(CONNECTION_MESSAGE);
  });

  it('reports a connection problem for server errors (5xx)', () => {
    expect(purchaseErrorMessage(httpError(500))).toBe(CONNECTION_MESSAGE);
    expect(purchaseErrorMessage(httpError(503))).toBe(CONNECTION_MESSAGE);
  });

  it('explains that the student is not enrolled on 403', () => {
    expect(purchaseErrorMessage(httpError(403))).toContain('inscripto');
  });

  it('explains that the offer is gone on 404', () => {
    expect(purchaseErrorMessage(httpError(404))).toBe('Esta oferta ya no está disponible.');
  });

  it('uses the problem+json detail on 409 when present', () => {
    const error = httpError(409, { detail: 'La oferta no tiene stock disponible.' });

    expect(purchaseErrorMessage(error)).toBe('La oferta no tiene stock disponible.');
  });

  it('falls back to a generic availability message on 409 without detail', () => {
    expect(purchaseErrorMessage(httpError(409))).toBe(
      'La oferta no está disponible en este momento.',
    );
  });

  it('uses the generic message for 400 and other statuses', () => {
    expect(purchaseErrorMessage(httpError(400, { detail: 'offerId must not be null' }))).toBe(
      GENERIC_MESSAGE,
    );
    expect(purchaseErrorMessage(httpError(422))).toBe(GENERIC_MESSAGE);
  });

  it('uses the generic message for non-HTTP errors', () => {
    expect(purchaseErrorMessage(new Error('boom'))).toBe(GENERIC_MESSAGE);
    expect(purchaseErrorMessage(undefined)).toBe(GENERIC_MESSAGE);
  });
});

describe('shouldReuseIdempotencyKey', () => {
  it('reuses the key when the request may not have reached the server', () => {
    expect(shouldReuseIdempotencyKey(httpError(0))).toBe(true);
    expect(shouldReuseIdempotencyKey(httpError(500))).toBe(true);
    expect(shouldReuseIdempotencyKey(httpError(503))).toBe(true);
  });

  it('requires a fresh key for every 4xx response', () => {
    for (const status of [400, 403, 404, 409, 422]) {
      expect(shouldReuseIdempotencyKey(httpError(status))).toBe(false);
    }
  });

  it('requires a fresh key for non-HTTP errors', () => {
    expect(shouldReuseIdempotencyKey(new Error('boom'))).toBe(false);
  });
});
