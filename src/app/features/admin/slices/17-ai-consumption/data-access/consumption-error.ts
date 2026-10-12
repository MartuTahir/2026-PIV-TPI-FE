import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../../../../../core/models/problem-details.model';

import { DecimalUsd } from './decimal-usd';

/**
 * Failures of the llm-service (Tema 07) consumption endpoints, as the screens read them.
 *
 * The service answers `application/problem+json` with a `type` like `urn:tpi:llm:problem:<slug>`
 * and the `error` extension. The screens branch on `error` and `status`, never on `detail`. The auth
 * interceptor may wrap the body in an `ApiError`, and the case converter turns its keys into
 * camelCase (`retry_after` → `retryAfter`), so both shapes are read here.
 */

/** Values of the `error` extension in the contract. */
export const CONSUMPTION_ERROR_CODES = [
  'forbidden',
  'not_found',
  'invalid_parameter',
  'invalid_amount',
  'idempotency_conflict',
  'budget_exceeded',
  'dependency_unavailable',
] as const;

/** One value of the `error` extension. */
export type ConsumptionErrorCode = (typeof CONSUMPTION_ERROR_CODES)[number];

/** What a screen needs to know about a failure. */
export interface ConsumptionProblem {
  /** HTTP status; 0 when the request got no answer. */
  status: number;
  /** `error` extension; null when there is none (the 401 of the shared filter) or it is unknown. */
  code: ConsumptionErrorCode | null;
  /** Seconds the service suggests waiting before a retry (503). */
  retryAfterSeconds: number | null;
  /** Lowest amount accepted (`422 invalid_amount`). */
  minimumUsd: DecimalUsd | null;
  /** Amount still available in the course (`409 budget_exceeded`). */
  availableUsd: DecimalUsd | null;
  /** Parameter the service refused (`422 invalid_parameter`). */
  parameter: string | null;
}

const ERRORS = 'admin.aiConsumption.errors';

/** Translation key of the message of each contract code. */
export const CONSUMPTION_ERROR_KEYS: Readonly<Record<ConsumptionErrorCode, string>> = {
  forbidden: `${ERRORS}.forbidden`,
  not_found: `${ERRORS}.notFound`,
  invalid_parameter: `${ERRORS}.invalidParameter`,
  invalid_amount: `${ERRORS}.invalidAmount`,
  idempotency_conflict: `${ERRORS}.idempotencyConflict`,
  budget_exceeded: `${ERRORS}.budgetExceeded`,
  dependency_unavailable: `${ERRORS}.dependencyUnavailable`,
};

const STATUS_NO_ANSWER = 0;
const STATUS_UNAUTHENTICATED = 401;
const STATUS_FORBIDDEN = 403;
const STATUS_UNAVAILABLE = 503;

/**
 * Reads a failure of a consumption request.
 *
 * @param error thrown value of the request (`ApiError`, `HttpErrorResponse` or anything else).
 * @returns the failure as the screens read it.
 */
export function toConsumptionProblem(error: unknown): ConsumptionProblem {
  const { status, body } = unwrap(error);
  return {
    status,
    code: codeOf(body['error']),
    retryAfterSeconds: numberOf(body['retryAfter']),
    minimumUsd: textOf(body['minimumUsd']),
    availableUsd: textOf(body['availableUsd']),
    parameter: textOf(body['parameter']),
  };
}

/**
 * Translation key of the message to show for a failure.
 *
 * @param problem failure as `toConsumptionProblem` reads it.
 * @returns the key of the contract code, or one chosen by the status when there is no code.
 */
export function consumptionErrorKey(problem: ConsumptionProblem): string {
  if (problem.code) {
    return CONSUMPTION_ERROR_KEYS[problem.code];
  }
  switch (problem.status) {
    case STATUS_NO_ANSWER:
      return `${ERRORS}.network`;
    case STATUS_UNAUTHENTICATED:
      return `${ERRORS}.unauthenticated`;
    case STATUS_FORBIDDEN:
      return CONSUMPTION_ERROR_KEYS.forbidden;
    case STATUS_UNAVAILABLE:
      return CONSUMPTION_ERROR_KEYS.dependency_unavailable;
    default:
      return `${ERRORS}.unexpected`;
  }
}

/**
 * Status and body of a thrown value.
 *
 * @param error thrown value.
 * @returns the status (0 when there is none) and the body as a record (empty when there is none).
 */
function unwrap(error: unknown): { status: number; body: Record<string, unknown> } {
  if (error instanceof ApiError) {
    const body = asRecord(error.problem);
    return { status: numberOf(body['status']) ?? STATUS_NO_ANSWER, body };
  }
  if (error instanceof HttpErrorResponse) {
    return { status: error.status, body: asRecord(error.error) };
  }
  return { status: STATUS_NO_ANSWER, body: {} };
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function codeOf(value: unknown): ConsumptionErrorCode | null {
  return (CONSUMPTION_ERROR_CODES as readonly unknown[]).includes(value)
    ? (value as ConsumptionErrorCode)
    : null;
}

function numberOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function textOf(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}
