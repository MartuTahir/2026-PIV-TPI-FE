import { HttpErrorResponse } from '@angular/common/http';

import { TimeoutError } from 'rxjs';

import { I18nPort } from '../../../core/i18n';
import { ApiError } from '../../../core/models/problem-details.model';

import { parseEnrollmentError } from './enrollment-notice.models';
import { COURSE_CLOSED_SLUG as COURSE_CLOSED } from './market-api-error';

/**
 * Dictionary keys of the student-facing messages for a purchase request that tpi-market
 * did not accept. The backend `detail` is never shown: tpi-market writes it for developers
 * and it names internal offer and course ids.
 */
export const PURCHASE_ERROR_KEYS = {
  CONNECTION: 'marketplace.errors.purchase.CONNECTION',
  GENERIC: 'marketplace.errors.purchase.GENERIC',
  ROLE_NOT_ALLOWED: 'marketplace.errors.purchase.ROLE_NOT_ALLOWED',
  OFFER_GONE: 'marketplace.errors.purchase.OFFER_GONE',
  OFFER_INACTIVE: 'marketplace.errors.purchase.OFFER_INACTIVE',
  OUT_OF_STOCK: 'marketplace.errors.purchase.OUT_OF_STOCK',
  COURSE_CLOSED: 'marketplace.errors.purchase.COURSE_CLOSED',
  OFFER_EXPIRED: 'marketplace.errors.purchase.OFFER_EXPIRED',
  IDEMPOTENCY_CONFLICT: 'marketplace.errors.purchase.IDEMPOTENCY_CONFLICT',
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
function apiErrorMessage(i18n: I18nPort, error: ApiError): string {
  const enrollmentNotice = parseEnrollmentError(i18n, error);
  if (enrollmentNotice) {
    return enrollmentNotice.message;
  }

  // ErrorTypeSlug only lists the Gateway's platform slugs; tpi-market adds its own.
  const slug: string | null = error.slug;
  switch (slug) {
    case 'access-denied':
      return i18n.t(PURCHASE_ERROR_KEYS.ROLE_NOT_ALLOWED);
    case MARKET_SLUGS.OFFER_NOT_FOUND:
      return i18n.t(PURCHASE_ERROR_KEYS.OFFER_GONE);
    case MARKET_SLUGS.OFFER_INACTIVE:
      return i18n.t(PURCHASE_ERROR_KEYS.OFFER_INACTIVE);
    case MARKET_SLUGS.OFFER_OUT_OF_STOCK:
      return i18n.t(PURCHASE_ERROR_KEYS.OUT_OF_STOCK);
    case MARKET_SLUGS.OFFER_EXPIRED:
      return i18n.t(PURCHASE_ERROR_KEYS.OFFER_EXPIRED);
    case MARKET_SLUGS.IDEMPOTENCY_CONFLICT:
      return i18n.t(PURCHASE_ERROR_KEYS.IDEMPOTENCY_CONFLICT);
    case MARKET_SLUGS.COURSE_CLOSED:
      return i18n.t(PURCHASE_ERROR_KEYS.COURSE_CLOSED);
    default:
      return i18n.t(
        isTransientFailure(error) ? PURCHASE_ERROR_KEYS.CONNECTION : PURCHASE_ERROR_KEYS.GENERIC,
      );
  }
}

/**
 * Translates a failed purchase request into a student-facing message.
 *
 * `authInterceptor` turns every problem+json response into an {@link ApiError};
 * anything else (no response, a non-problem body, a non-HTTP error) only tells
 * whether the request may have been lost on the way.
 * @param i18n translation port, read in the active language
 * @param error the failed request
 * @returns the message for the student
 */
export function purchaseErrorMessage(i18n: I18nPort, error: unknown): string {
  if (error instanceof ApiError) {
    return apiErrorMessage(i18n, error);
  }
  return i18n.t(
    isTransientFailure(error) ? PURCHASE_ERROR_KEYS.CONNECTION : PURCHASE_ERROR_KEYS.GENERIC,
  );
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

/**
 * Dictionary keys of messages when canceling an in-progress purchase (US-9734).
 */
export const CANCEL_ERROR_KEYS = {
  NOT_CANCELLABLE: 'marketplace.errors.cancel.NOT_CANCELLABLE',
  GENERIC: 'marketplace.errors.cancel.GENERIC',
} as const;

export const CANCEL_MARKET_SLUGS = {
  ORDER_NOT_CANCELLABLE: 'ORDER_NOT_CANCELLABLE',
  ORDER_NOT_CANCELLABLE_KEBAB: 'order-not-cancellable',
} as const;

/**
 * True when the order cancellation was rejected because the order is past the cancellation window.
 */
export function isOrderNotCancellableError(error: unknown): boolean {
  if (error instanceof ApiError) {
    const slug: string | null = error.slug;
    const problem = error.problem as unknown as Record<string, unknown>;
    return (
      slug === CANCEL_MARKET_SLUGS.ORDER_NOT_CANCELLABLE ||
      slug === CANCEL_MARKET_SLUGS.ORDER_NOT_CANCELLABLE_KEBAB ||
      problem['code'] === 'ORDER_NOT_CANCELLABLE' ||
      problem['code'] === 'order-not-cancellable'
    );
  }
  if (error instanceof HttpErrorResponse) {
    const body =
      typeof error.error === 'object' && error.error !== null
        ? (error.error as Record<string, unknown>)
        : undefined;
    return (
      body?.['code'] === 'ORDER_NOT_CANCELLABLE' ||
      body?.['code'] === 'order-not-cancellable' ||
      body?.['slug'] === 'ORDER_NOT_CANCELLABLE' ||
      body?.['slug'] === 'order-not-cancellable'
    );
  }
  return false;
}

/**
 * Translates a failed order cancellation into a student-facing message (US-9734).
 */
export function cancelOrderErrorMessage(i18n: I18nPort, error: unknown): string {
  if (isOrderNotCancellableError(error)) {
    return i18n.t(CANCEL_ERROR_KEYS.NOT_CANCELLABLE);
  }
  return i18n.t(CANCEL_ERROR_KEYS.GENERIC);
}
