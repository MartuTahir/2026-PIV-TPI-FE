import { HttpErrorResponse } from '@angular/common/http';

import { TimeoutError } from 'rxjs';

import { ApiError } from '../../../core/models/problem-details.model';

import { parseEnrollmentError } from './enrollment-notice.models';
import { COURSE_CLOSED_SLUG as COURSE_CLOSED } from './market-api-error';

/**
 * Student-facing messages for a purchase request that tpi-market did not accept.
 * The backend `detail` is never shown: tpi-market writes it for developers and it
 * names internal offer and course ids.
 */
export const PURCHASE_ERROR_MESSAGES = {
  CONNECTION: 'No pudimos conectar con el mercado. Probá de nuevo en unos segundos.',
  GENERIC: 'No pudimos procesar la compra.',
  ROLE_NOT_ALLOWED: 'Tu rol no puede comprar en la vitrina de alumnos.',
  OFFER_GONE: 'Esta oferta ya no está disponible.',
  OFFER_INACTIVE: 'Esta oferta ya no está publicada.',
  OUT_OF_STOCK: 'Se agotó el stock de esta oferta.',
  COURSE_CLOSED: 'La cursada terminó: ya no se pueden hacer compras en este curso.',
  OFFER_EXPIRED: 'Esta oferta ya venció.',
  IDEMPOTENCY_CONFLICT: 'Conflicto con la clave de compra. Podés reintentar ahora.',
} as const;

/**
 * Problem type slugs that tpi-market's `GlobalExceptionHandler` returns for
 * `POST /api/market/courses/{courseId}/orders` and that need their own message.
 * The enrollment ones (`student-not-enrolled`, `course-service-unavailable`)
 * are resolved by `parseEnrollmentError`.
 */
const MARKET_SLUGS = {
  OFFER_NOT_FOUND: 'catalog-offer-not-found',
  OFFER_INACTIVE: 'catalog-offer-inactive',
  OFFER_OUT_OF_STOCK: 'catalog-offer-out-of-stock',
  OFFER_EXPIRED: 'catalog-offer-expired',
  IDEMPOTENCY_CONFLICT: 'idempotency-key-conflict',
  COURSE_CLOSED,
} as const;

/**
 * True when the request may not have reached tpi-market or was not processed by it:
 * no response at all (status 0), no response in time (`TimeoutError`, see
 * `PURCHASE_REQUEST_TIMEOUT_MS`) or a server-side failure (5xx, including the
 * Gateway's `service-unavailable` and Mercado's `course-service-unavailable`).
 */
function isTransientFailure(error: unknown): boolean {
  if (error instanceof TimeoutError) {
    return true;
  }
  if (error instanceof ApiError) {
    return error.problem.status >= 500;
  }
  return error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500);
}

/** Message for a problem+json rejection; branches on `ApiError.slug`, never on the status alone. */
function apiErrorMessage(error: ApiError): string {
  const enrollmentNotice = parseEnrollmentError(error);
  if (enrollmentNotice) {
    return enrollmentNotice.message;
  }

  // ErrorTypeSlug only lists the Gateway's platform slugs; tpi-market adds its own.
  const slug: string | null = error.slug;
  switch (slug) {
    case 'access-denied':
      return PURCHASE_ERROR_MESSAGES.ROLE_NOT_ALLOWED;
    case MARKET_SLUGS.OFFER_NOT_FOUND:
      return PURCHASE_ERROR_MESSAGES.OFFER_GONE;
    case MARKET_SLUGS.OFFER_INACTIVE:
      return PURCHASE_ERROR_MESSAGES.OFFER_INACTIVE;
    case MARKET_SLUGS.OFFER_OUT_OF_STOCK:
      return PURCHASE_ERROR_MESSAGES.OUT_OF_STOCK;
    case MARKET_SLUGS.OFFER_EXPIRED:
      return PURCHASE_ERROR_MESSAGES.OFFER_EXPIRED;
    case MARKET_SLUGS.IDEMPOTENCY_CONFLICT:
      return PURCHASE_ERROR_MESSAGES.IDEMPOTENCY_CONFLICT;
    case MARKET_SLUGS.COURSE_CLOSED:
      return PURCHASE_ERROR_MESSAGES.COURSE_CLOSED;
    default:
      return isTransientFailure(error)
        ? PURCHASE_ERROR_MESSAGES.CONNECTION
        : PURCHASE_ERROR_MESSAGES.GENERIC;
  }
}

/**
 * Translates a failed purchase request into a student-facing message.
 *
 * `authInterceptor` turns every problem+json response into an {@link ApiError};
 * anything else (no response, a non-problem body, a non-HTTP error) only tells
 * whether the request may have been lost on the way.
 */
export function purchaseErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return apiErrorMessage(error);
  }
  return isTransientFailure(error)
    ? PURCHASE_ERROR_MESSAGES.CONNECTION
    : PURCHASE_ERROR_MESSAGES.GENERIC;
}

/**
 * Decides whether a retry must keep the previous idempotency key.
 *
 * tpi-market replays the original `202` when it receives the same key with the
 * same content, so the key is reused only when the request may not have reached
 * (status 0), been answered in time by (timeout) or been processed by (5xx) the
 * server: retrying with it can never create a second order. Any 4xx is a terminal
 * answer for that attempt (a 409 may even mean the key is already bound to a
 * different purchase), so the next attempt needs a fresh key; so does any error
 * whose cause is unknown.
 */
export function shouldReuseIdempotencyKey(error: unknown): boolean {
  return isTransientFailure(error);
}

/** Loggable fields of a failed purchase request. */
export interface PurchaseFailureDetails {
  readonly status?: number;
  readonly slug?: string;
  /** Gateway/Mercado request id, to find the request in the backend logs. */
  readonly requestId?: string;
  readonly message?: string;
}

/**
 * Pulls the fields worth logging out of a purchase failure. `LoggerService`
 * serializes only enumerable properties, so an `Error`'s `message` would be
 * lost if the error were logged on its own.
 */
export function purchaseFailureDetails(error: unknown): PurchaseFailureDetails {
  if (error instanceof ApiError) {
    return {
      status: error.problem.status,
      slug: error.slug ?? undefined,
      requestId: error.problem.requestId,
      message: error.message,
    };
  }
  if (error instanceof HttpErrorResponse) {
    return { status: error.status, message: error.message };
  }
  if (error instanceof Error) {
    return { message: error.message };
  }
  return {};
}
