import { HttpErrorResponse } from '@angular/common/http';

/**
 * How the economy page explains a failed read:
 * - `no-account`: Accounting has no account for the student in that course yet;
 * - `forbidden`: the signed-in role cannot read it;
 * - `unavailable`: the service or the gateway did not answer, or the route is not exposed;
 * - `unknown`: anything else.
 */
export type AccountingLoadErrorKind = 'no-account' | 'forbidden' | 'unavailable' | 'unknown';

/** A failed read, reduced to what the page may show. Never the backend message. */
export interface AccountingLoadError {
  kind: AccountingLoadErrorKind;
  /** HTTP status; `0` when the request never got an answer. */
  status?: number;
  /** Stable code of the Accounting `ErrorApi` (`error`), e.g. `ACCOUNT_NOT_FOUND`. */
  code?: string;
  /** Id of the request in the Accounting logs, to report the case. */
  requestId?: string;
}

/** Statuses that mean nobody answered behind the gateway. */
const UNAVAILABLE_STATUSES: ReadonlySet<number> = new Set([0, 502, 503, 504]);

/**
 * Body of an Accounting `ErrorApi` once `caseConverterInterceptor` turned it into
 * camelCase: `error` is the stable code and `requestId` the request id.
 */
interface ErrorApiBody {
  error?: unknown;
  requestId?: unknown;
}

const asText = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined;

/**
 * Classifies an error of an Accounting read. A 404 only means "no account" when Accounting
 * says `ACCOUNT_NOT_FOUND`: a bare 404 comes from a route that is not exposed (feature flag
 * off, or the gateway allowlist), so it reads as unavailable.
 */
export function toAccountingLoadError(error: unknown): AccountingLoadError {
  if (!(error instanceof HttpErrorResponse)) {
    return { kind: 'unknown' };
  }
  const body = (
    typeof error.error === 'object' && error.error !== null ? error.error : {}
  ) as ErrorApiBody;
  const code = asText(body.error);
  const requestId = asText(body.requestId) ?? asText(error.headers?.get('X-Request-Id'));
  const status = error.status;
  const details = {
    status,
    ...(code ? { code } : {}),
    ...(requestId ? { requestId } : {}),
  };

  if (status === 404 && code === 'ACCOUNT_NOT_FOUND') {
    return { kind: 'no-account', ...details };
  }
  if (status === 403) {
    return { kind: 'forbidden', ...details };
  }
  if (UNAVAILABLE_STATUSES.has(status) || status === 404) {
    return { kind: 'unavailable', ...details };
  }
  return { kind: 'unknown', ...details };
}
