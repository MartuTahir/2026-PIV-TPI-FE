import { Injectable, inject, signal } from '@angular/core';
import { HttpContext } from '@angular/common/http';

import { Observable, catchError, map, throwError } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';

import {
  EvaluationRubricRequest,
  EvaluationRubricResponse,
  withStyleChecks,
} from './rubric-authoring.models';
import { PRACTICAL_CHALLENGE_API_PATH, challengeEndpoint } from './practical-challenges.service';
import {
  WriteHttpError,
  WriteHttpErrorDetails,
  WriteHttpResponseError,
  toWriteHttpError,
} from './write-http-error';

/**
 * Endpoint of the catalog of evaluation profile presets.
 * @returns the evaluation profiles endpoint
 */
export const evaluationProfilesEndpoint = (): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/evaluation-profiles`;

/**
 * Endpoint that reads and replaces the evaluation rubric of a challenge.
 * @param challengeId challenge identifier
 * @returns the challenge rubric endpoint
 */
export const challengeRubricEndpoint = (challengeId: string): string =>
  `${challengeEndpoint(challengeId)}/evaluation-rubric`;

/**
 * Professor authoring of the evaluation rubric of a practical challenge (G05).
 *
 * Reads are declarative `httpResource` queries: the preset catalog and the
 * rubric of the selected challenge. Both stay disabled until a challenge is
 * selected, so the rubric tab only hits the backend once it is opened. The
 * replacement is an event-driven Observable.
 */
@Injectable({ providedIn: 'root' })
export class RubricAuthoringService {
  private readonly httpService = inject(HttpGenericService);
  private readonly challengeId = signal<string | undefined>(undefined);

  /**
   * Catalog of evaluation profile presets. Disabled while no challenge id is
   * selected.
   */
  readonly profiles = this.httpService.resource<EvaluationRubricResponse[]>(
    () =>
      this.challengeId()
        ? {
            url: evaluationProfilesEndpoint(),
            context: new HttpContext().set(SKIP_ERROR_TOAST, true),
          }
        : undefined,
    { parse: value => (value as EvaluationRubricResponse[]).map(withStyleChecks) },
  );

  /**
   * Rubric of the selected challenge. Disabled while no challenge id is
   * selected.
   */
  readonly rubric = this.httpService.resource<EvaluationRubricResponse>(
    () => {
      const id = this.challengeId();
      return id
        ? {
            url: challengeRubricEndpoint(id),
            context: new HttpContext().set(SKIP_ERROR_TOAST, true),
          }
        : undefined;
    },
    { parse: value => withStyleChecks(value as EvaluationRubricResponse) },
  );

  /**
   * Selects the challenge whose rubric is authored.
   * @param challengeId challenge identifier, or undefined to disable both reads
   */
  select(challengeId: string | undefined): void {
    this.challengeId.set(challengeId);
  }

  /**
   * Reloads the catalog and the rubric, used by the retry action.
   */
  reload(): void {
    this.profiles.reload();
    this.rubric.reload();
  }

  /**
   * Replaces the rubric of the selected challenge. A `409` means the rubric
   * changed meanwhile: the caller re-reads it. The change only affects new
   * attempts.
   * @param request preset reference and, in custom mode, the weights
   * @returns the rubric as the backend stored it
   */
  save(request: EvaluationRubricRequest): Observable<EvaluationRubricResponse> {
    const id = this.challengeId();
    if (!id) {
      return throwError(() => new Error('No challenge selected: call select() first'));
    }
    const path = challengeRubricEndpoint(id);
    const operation = `PUT ${path}`;
    // The conflict is handled by the caller, so the generic error toast is skipped.
    const context = new HttpContext().set(SKIP_ERROR_TOAST, true);
    return this.httpService.put<EvaluationRubricResponse>(path, request, { context }).pipe(
      catchError(error => throwError(() => this.toWriteError(error, operation))),
      map(value => {
        if (value === null || value === undefined) {
          throw new WriteHttpResponseError('empty-body', operation);
        }
        return withStyleChecks(value);
      }),
    );
  }

  private toWriteError(
    error: unknown,
    operation: string,
  ): RubricWriteError | WriteHttpResponseError {
    return toWriteHttpError(
      error,
      operation,
      (status, message, details) => new RubricWriteError(status, message, details),
    );
  }
}

/**
 * Error of a failed rubric write. Carries the HTTP status so callers can branch
 * on `409` (the rubric changed while it was being edited) or `400`.
 */
export class RubricWriteError extends WriteHttpError {
  constructor(status: number, message: string, details?: WriteHttpErrorDetails) {
    super(status, message, details);
    this.name = 'RubricWriteError';
  }
}
