import { HttpErrorResponse } from '@angular/common/http';

import { I18nPort } from '../../../core/i18n';
import { ApiError } from '../../../core/models/problem-details.model';

/** One field-level error of a tpi-market problem+json response. */
export interface MarketFieldError {
  field: string;
  message: string;
}

/** The parts of a tpi-market error the Mercado screens show. */
export interface MarketProblem {
  /** HTTP status, when known. */
  status?: number;
  /** Human-readable explanation of the problem (RFC 9457 `detail`). */
  detail?: string;
  /** Field errors as sent by tpi-market, `configuration.` prefix included. */
  errors: MarketFieldError[];
}

/**
 * problem+json body fields read here. `errors` is read as unknown entries because the common
 * error contract (`{ field, code, params }`) and tpi-market (`{ field, message }`, kept while the
 * front migrates) both use that name; `fromBody` keeps only the entries with a `message`.
 */
interface MarketProblemBody {
  status?: number;
  detail?: string;
  errors?: readonly unknown[];
}

function fromBody(body: MarketProblemBody | null | undefined, status?: number): MarketProblem {
  const errors = body?.errors;
  return {
    status: status ?? body?.status,
    detail: body?.detail,
    errors: Array.isArray(errors)
      ? errors.filter((entry: unknown): entry is MarketFieldError => {
          if (typeof entry !== 'object' || entry === null) return false;
          const field = entry as Record<string, unknown>;
          return typeof field['field'] === 'string' && typeof field['message'] === 'string';
        })
      : [],
  };
}

/**
 * Reads a tpi-market error, whatever shape it reaches the Mercado screens in:
 * - `ApiError`: what `authInterceptor` throws for every problem+json response,
 *   so this is the usual case. The raw body lives in `problem`.
 * - `HttpErrorResponse`: a response that is not problem+json, e.g. a proxy
 *   502/504 or a network failure (status 0).
 * - Anything else is looked up in `.cause`, in case the error comes wrapped.
 */
export function marketProblemOf(error: unknown): MarketProblem | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  if (error instanceof ApiError) {
    // `problem` is the raw problem+json body, so tpi-market's `errors` is there too.
    return fromBody(error.problem);
  }
  if (error instanceof HttpErrorResponse) {
    const body =
      typeof error.error === 'object' && error.error !== null
        ? (error.error as MarketProblemBody)
        : undefined;
    return fromBody(body, error.status);
  }
  return marketProblemOf((error as { cause?: unknown }).cause);
}

/**
 * Slugs of the 403 responses that mean "you may not manage this":
 * the Gateway/Spring `access-denied` and tpi-market's `professor-not-assigned`
 * (a professor who is not on the cohort's staff).
 */
const FORBIDDEN_SLUGS: ReadonlySet<string> = new Set(['access-denied', 'professor-not-assigned']);

/**
 * True when a tpi-market error is a genuine access-denied response.
 * An `ApiError` (thrown by `authInterceptor` for every problem+json response)
 * narrows on its `slug`, since a 403 shares the status with unrelated
 * conditions such as `pending-account` or `password-change-required`. Any
 * other shape (e.g. a raw `HttpErrorResponse` with no slug) falls back to
 * the HTTP status.
 */
export function isMarketForbidden(error: unknown): boolean {
  if (error instanceof ApiError) {
    // ErrorTypeSlug only lists the Gateway's platform slugs; tpi-market adds its own.
    const slug: string | null = error.slug;
    return slug !== null && FORBIDDEN_SLUGS.has(slug);
  }
  return marketProblemOf(error)?.status === 403;
}

/** Slug of the 403 tpi-market returns for any purchase, publication or edition in a closed course. */
export const COURSE_CLOSED_SLUG = 'course-closed';

/**
 * True when tpi-market rejected the request because Courses archived the course.
 * Checked before {@link isMarketForbidden}: both are 403s, but this one is not an
 * access problem, so the screens explain the closure instead of showing "forbidden".
 */
export function isCourseClosedError(error: unknown): boolean {
  // ErrorTypeSlug only lists the Gateway's platform slugs; tpi-market adds its own.
  return error instanceof ApiError && (error.slug as string | null) === COURSE_CLOSED_SLUG;
}

/**
 * Message to show for a tpi-market error: its `detail` when there is one;
 * otherwise the HTTP status, or a connection message for status 0 (no
 * response); otherwise `defaultMessage`. A non-HTTP error's own `message` is
 * never shown: it is technical and in English, and the screens are translated.
 * @param i18n translation port, read in the active language
 * @param error the caught error
 * @param defaultMessage what to show when the error says nothing
 * @returns the message to show
 */
export function marketErrorMessage(i18n: I18nPort, error: unknown, defaultMessage: string): string {
  const problem = marketProblemOf(error);
  if (problem?.detail) {
    return problem.detail;
  }
  if (problem?.status === 0) {
    return i18n.t('marketplace.errors.market.connect');
  }
  if (problem?.status !== undefined) {
    return i18n.t('marketplace.errors.market.status', { status: problem.status });
  }
  return defaultMessage;
}
