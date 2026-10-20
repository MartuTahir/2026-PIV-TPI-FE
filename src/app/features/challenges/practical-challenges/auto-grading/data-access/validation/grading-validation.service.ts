import { HttpErrorResponse } from '@angular/common/http';

import { Observable, catchError, map, of } from 'rxjs';

import { HttpGenericService } from '../../../../../../core/http';
import { skipCaseConversion } from '../../../../../../core/interceptors/case-converter.interceptor';
import { SANDBOX_API_PATH } from '../auto-grading.models';

import {
  GradingValidationErrorKind,
  GradingValidationResult,
  SandboxFieldErrorWire,
} from './grading-validation.models';

/**
 * Endpoint that validates a `grading.yml` text against the Sandbox rules.
 * `HttpGenericService` prepends `environment.apiUrl` (`/api`).
 * @returns the validation endpoint path
 */
export const gradingConfigValidateEndpoint = (): string =>
  `${SANDBOX_API_PATH}/grading/config/validate`;

/** Wire body of the validation request; the key is sent in snake_case as is. */
interface GradingConfigValidateBody {
  readonly grading_config: string;
}

/** Fields of the Sandbox 422 problem body that the client reads. */
interface InvalidGradingConfigBody {
  readonly params?: { readonly errorCount?: unknown };
  readonly errors?: unknown;
}

/**
 * Validates a `grading.yml` text against the Sandbox (HU-8.3-T9). It sends the text as is and maps
 * the answer: 200 is valid (its warnings are ignored), 422 is invalid with its errors, and 400,
 * 401/403 and anything else are the error kinds the UI shows. Read-only: it never changes the text.
 * A plain function over `HttpGenericService`, so stores built with only that provider can use it.
 * @param http the shared HTTP service
 * @param gradingConfig the `tests/grading.yml` text, unchanged
 * @returns one result; it never errors
 */
export function validateGradingConfig(
  http: HttpGenericService,
  gradingConfig: string,
): Observable<GradingValidationResult> {
  return http
    .post<unknown, GradingConfigValidateBody>(
      gradingConfigValidateEndpoint(),
      { grading_config: gradingConfig },
      { context: skipCaseConversion() },
    )
    .pipe(
      map((): GradingValidationResult => ({ kind: 'valid' })),
      catchError((error: unknown) => of(resultOfError(error))),
    );
}

/**
 * Maps a failed call to its result.
 * @param error what the HTTP call threw
 * @returns the invalid result for a 422, the error kind otherwise
 */
function resultOfError(error: unknown): GradingValidationResult {
  if (!(error instanceof HttpErrorResponse)) {
    return { kind: 'error', error: 'unavailable' };
  }
  if (error.status === 422) {
    const body = (error.error ?? {}) as InvalidGradingConfigBody;
    const errors = Array.isArray(body.errors) ? (body.errors as SandboxFieldErrorWire[]) : [];
    const total = body.params?.errorCount;
    return {
      kind: 'invalid',
      errors,
      errorCount: typeof total === 'number' && total >= errors.length ? total : errors.length,
    };
  }
  return { kind: 'error', error: errorKind(error.status) };
}

function errorKind(status: number): GradingValidationErrorKind {
  if (status === 400) {
    return 'badRequest';
  }
  return status === 401 || status === 403 ? 'forbidden' : 'unavailable';
}
