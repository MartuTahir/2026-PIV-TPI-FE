import { HttpErrorResponse } from '@angular/common/http';

import { TimeoutError } from 'rxjs';

import { describe, expect, it } from 'vitest';

import {
  ApiError,
  ProblemDetails,
  problemTypeSlug,
} from '../../../core/models/problem-details.model';

import { ENROLLMENT_NOTICE_MESSAGES } from './enrollment-notice.models';
import {
  PURCHASE_ERROR_MESSAGES,
  purchaseErrorMessage,
  purchaseFailureDetails,
  shouldReuseIdempotencyKey,
} from './orders.errors';

/** Builds the ApiError that authInterceptor throws for a tpi-market problem+json response. */
function apiError(slug: string, status: number, detail = ''): ApiError {
  const problem: ProblemDetails = {
    type: `https://tpi.utn.frc/errors/${slug}`,
    title: 'Error',
    status,
    detail,
    instance: '/api/market/courses/course-1/orders',
    requestId: 'request-1',
  };
  return new ApiError(problem, problemTypeSlug(problem));
}

/** Real tpi-market details: they name internal ids and must never reach the student. */
const INACTIVE_DETAIL = "La oferta con id '7' no está publicada actualmente.";
const OUT_OF_STOCK_DETAIL = "La oferta con id '7' no tiene stock disponible.";
const NOT_FOUND_DETAIL = "La oferta con id '7' no existe en el curso 'course-1'.";

/** A failure that never became an ApiError (no response, or a body that is not problem+json). */
function httpError(status: number): HttpErrorResponse {
  return new HttpErrorResponse({ status, statusText: 'Error' });
}

describe('purchaseErrorMessage', () => {
  it('reports a connection problem when the request never reached the server (status 0)', () => {
    expect(purchaseErrorMessage(httpError(0))).toBe(PURCHASE_ERROR_MESSAGES.CONNECTION);
  });

  it('reports a connection problem when tpi-market did not answer in time', () => {
    expect(purchaseErrorMessage(new TimeoutError())).toBe(PURCHASE_ERROR_MESSAGES.CONNECTION);
  });

  it('reports a connection problem for a server error without problem details', () => {
    expect(purchaseErrorMessage(httpError(502))).toBe(PURCHASE_ERROR_MESSAGES.CONNECTION);
  });

  it('reports a connection problem when Mercado is unavailable or fails unexpectedly', () => {
    expect(purchaseErrorMessage(apiError('service-unavailable', 503))).toBe(
      PURCHASE_ERROR_MESSAGES.CONNECTION,
    );
    expect(purchaseErrorMessage(apiError('unexpected-error', 500))).toBe(
      PURCHASE_ERROR_MESSAGES.CONNECTION,
    );
  });

  it('reuses the enrollment notice copy when the student is not enrolled', () => {
    expect(purchaseErrorMessage(apiError('student-not-enrolled', 403))).toBe(
      ENROLLMENT_NOTICE_MESSAGES.NOT_ENROLLED_DESCRIPTION,
    );
  });

  it('reuses the enrollment notice copy when the enrollment could not be verified', () => {
    expect(purchaseErrorMessage(apiError('course-service-unavailable', 503))).toBe(
      ENROLLMENT_NOTICE_MESSAGES.UNAVAILABLE_DESCRIPTION,
    );
  });

  it('does not mistake a role-based access-denied 403 for a missing enrollment', () => {
    expect(purchaseErrorMessage(apiError('access-denied', 403))).toBe(
      PURCHASE_ERROR_MESSAGES.ROLE_NOT_ALLOWED,
    );
  });

  it('explains that the offer is gone without echoing the backend detail and its ids', () => {
    const error = apiError('catalog-offer-not-found', 404, NOT_FOUND_DETAIL);

    expect(purchaseErrorMessage(error)).toBe(PURCHASE_ERROR_MESSAGES.OFFER_GONE);
    expect(purchaseErrorMessage(error)).not.toContain("'7'");
  });

  it('explains that the offer is no longer published without echoing the backend detail', () => {
    const message = purchaseErrorMessage(apiError('catalog-offer-inactive', 409, INACTIVE_DETAIL));

    expect(message).toBe(PURCHASE_ERROR_MESSAGES.OFFER_INACTIVE);
    expect(message).not.toContain("'7'");
  });

  it('explains that the offer ran out of stock without echoing the backend detail', () => {
    const message = purchaseErrorMessage(
      apiError('catalog-offer-out-of-stock', 409, OUT_OF_STOCK_DETAIL),
    );

    expect(message).toBe(PURCHASE_ERROR_MESSAGES.OUT_OF_STOCK);
    expect(message).not.toContain("'7'");
  });

  it('explains that the course is over without echoing the backend detail', () => {
    const message = purchaseErrorMessage(
      apiError('course-closed', 403, "El curso 'course-1' está cerrado: no admite compras."),
    );

    expect(message).toBe(PURCHASE_ERROR_MESSAGES.COURSE_CLOSED);
    expect(message).not.toContain('course-1');
  });

  it('explains that the offer expired when tpi-market answers catalog-offer-expired', () => {
    const message = purchaseErrorMessage(
      apiError('catalog-offer-expired', 409, 'La oferta ha expirado.'),
    );

    expect(message).toBe(PURCHASE_ERROR_MESSAGES.OFFER_EXPIRED);
  });

  it('explains an idempotency key conflict with its own specific message', () => {
    expect(purchaseErrorMessage(apiError('idempotency-key-conflict', 409, 'Clave usada.'))).toBe(
      PURCHASE_ERROR_MESSAGES.IDEMPOTENCY_CONFLICT,
    );
  });

  it('uses the generic message for validation errors', () => {
    expect(purchaseErrorMessage(apiError('validation-error', 400, 'Campos inválidos.'))).toBe(
      PURCHASE_ERROR_MESSAGES.GENERIC,
    );
  });

  it('never branches on the HTTP status alone', () => {
    expect(purchaseErrorMessage(httpError(403))).toBe(PURCHASE_ERROR_MESSAGES.GENERIC);
    expect(purchaseErrorMessage(httpError(404))).toBe(PURCHASE_ERROR_MESSAGES.GENERIC);
    expect(purchaseErrorMessage(httpError(409))).toBe(PURCHASE_ERROR_MESSAGES.GENERIC);
  });

  it('uses the generic message for non-HTTP errors', () => {
    expect(purchaseErrorMessage(new Error('boom'))).toBe(PURCHASE_ERROR_MESSAGES.GENERIC);
    expect(purchaseErrorMessage(undefined)).toBe(PURCHASE_ERROR_MESSAGES.GENERIC);
  });
});

describe('shouldReuseIdempotencyKey', () => {
  it('reuses the key when the request may not have reached the server', () => {
    expect(shouldReuseIdempotencyKey(httpError(0))).toBe(true);
    expect(shouldReuseIdempotencyKey(httpError(502))).toBe(true);
  });

  it('reuses the key when the request timed out, since it may still be processed', () => {
    expect(shouldReuseIdempotencyKey(new TimeoutError())).toBe(true);
  });

  it('reuses the key when the server failed before answering the purchase (5xx)', () => {
    expect(shouldReuseIdempotencyKey(apiError('service-unavailable', 503))).toBe(true);
    expect(shouldReuseIdempotencyKey(apiError('course-service-unavailable', 503))).toBe(true);
    expect(shouldReuseIdempotencyKey(apiError('unexpected-error', 500))).toBe(true);
  });

  it('requires a fresh key for every 4xx answer', () => {
    const answers = [
      apiError('validation-error', 400),
      apiError('student-not-enrolled', 403),
      apiError('catalog-offer-not-found', 404),
      apiError('catalog-offer-inactive', 409),
      apiError('idempotency-key-conflict', 409),
      httpError(400),
      httpError(409),
    ];
    for (const answer of answers) {
      expect(shouldReuseIdempotencyKey(answer)).toBe(false);
    }
  });

  it('requires a fresh key for non-HTTP errors', () => {
    expect(shouldReuseIdempotencyKey(new Error('boom'))).toBe(false);
    expect(shouldReuseIdempotencyKey(undefined)).toBe(false);
  });
});

describe('purchaseFailureDetails', () => {
  it('extracts the status, slug and request id of a problem+json rejection', () => {
    expect(
      purchaseFailureDetails(apiError('catalog-offer-inactive', 409, 'No publicada.')),
    ).toEqual({
      status: 409,
      slug: 'catalog-offer-inactive',
      requestId: 'request-1',
      message: 'No publicada.',
    });
  });

  it('extracts the status of an HTTP failure without problem details', () => {
    const failure = httpError(0);

    expect(purchaseFailureDetails(failure)).toEqual({ status: 0, message: failure.message });
  });

  it('keeps the message of a timeout or any other Error, which the logger would drop', () => {
    expect(purchaseFailureDetails(new TimeoutError())).toEqual({ message: 'Timeout has occurred' });
    expect(purchaseFailureDetails(new Error('boom'))).toEqual({ message: 'boom' });
  });

  it('returns no details for a non-Error value', () => {
    expect(purchaseFailureDetails('boom')).toEqual({});
  });
});
