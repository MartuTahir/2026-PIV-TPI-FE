import { HttpErrorResponse } from '@angular/common/http';

import { I18nParams } from '../../../../../core/i18n';

import { ConsumptionProblem } from './ai-consumption-timeseries.models';

// TODO(ai-consumption-base): the problem+json mapping is shared by the five screens; move it to the
// slice base (prompt 0) when it lands.

/** Translation key and params of an error message. */
export interface ProblemMessage {
  readonly key: string;
  readonly params?: I18nParams;
}

/** Range params of the timeseries: a `422` on them is a range problem, not a generic one. */
const RANGE_PARAMETERS: ReadonlySet<string> = new Set(['from', 'to']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Reads the problem+json of a failed llm-service request. The body keys are already in camelCase
 * (`retry_after` → `retryAfter`) because the case converter also converts error bodies.
 *
 * @param error Error of the resource or of the request.
 * @returns The problem, with the HTTP status when the body has none.
 */
export function readConsumptionProblem(error: unknown): ConsumptionProblem {
  if (!(error instanceof HttpErrorResponse)) {
    return {};
  }
  const body: Record<string, unknown> = isRecord(error.error) ? error.error : {};
  return {
    status: typeof body['status'] === 'number' ? body['status'] : error.status,
    title: typeof body['title'] === 'string' ? body['title'] : undefined,
    detail: typeof body['detail'] === 'string' ? body['detail'] : undefined,
    error: typeof body['error'] === 'string' ? body['error'] : undefined,
    parameter: typeof body['parameter'] === 'string' ? body['parameter'] : undefined,
    retryAfter: typeof body['retryAfter'] === 'number' ? body['retryAfter'] : undefined,
  };
}

/**
 * Maps a problem to the message the screen shows. Never shows a status code or an enum name: each
 * case says what happened and what to do next.
 *
 * @param problem Problem read with `readConsumptionProblem`.
 */
export function problemMessage(problem: ConsumptionProblem): ProblemMessage {
  switch (problem.status) {
    case 0:
      return { key: 'adminAiConsumption.errors.network' };
    case 401:
      return { key: 'adminAiConsumption.errors.unauthorized' };
    case 403:
      return { key: 'adminAiConsumption.errors.forbidden' };
    case 422:
      return problem.parameter && RANGE_PARAMETERS.has(problem.parameter)
        ? { key: 'adminAiConsumption.errors.invalidRange' }
        : { key: 'adminAiConsumption.errors.invalidParameter' };
    case 503:
      return problem.retryAfter && problem.retryAfter > 0
        ? {
            key: 'adminAiConsumption.errors.unavailableRetryAfter',
            params: { seconds: problem.retryAfter },
          }
        : { key: 'adminAiConsumption.errors.unavailable' };
    default:
      return { key: 'adminAiConsumption.errors.generic' };
  }
}
