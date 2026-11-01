import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable, catchError, map, of } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';

/** Path of the creator-owned grading rubric of a practical challenge (Desafíos prácticos). */
const rubricPath = (challengeId: string): string =>
  `/practical-challenge/challenges/${encodeURIComponent(challengeId)}/llm-grading-rubric`;

/** Whether the linked challenge already has criteria an AI corrector could grade with. */
export type CorrectorRubricStatus = 'ready' | 'missing' | 'failed';

/**
 * Whether the challenge a roadmap node links to already has a grading rubric.
 *
 * The AI corrector the node asks for needs criteria the subscriber already wrote: this read lets
 * the node editor say so while the teacher edits, instead of leaving the node asking for a
 * corrector that cannot run. It never creates or changes the rubric; a challenge without one is
 * `missing`, and a read that could not answer is `failed` so the editor offers a retry.
 *
 * `ready` means the rubric has criteria, which is as far as this contract goes: the grading
 * service still needs its own prompt version approved before the corrector runs, and neither this
 * projection (`criteria`, `rubricVersionId`, `rubricVersion`) nor any other endpoint the frontend
 * reads exposes that approval. Do not infer it here: a wrong `missing` would block a node whose
 * corrector works, and a wrong `ready` would promise a corrector that never runs.
 */
@Injectable({ providedIn: 'root' })
export class AiCorrectorRubricService {
  private readonly http = inject(HttpGenericService);

  /**
   * Reads the rubric of the linked challenge.
   * @param challengeId challenge the node links to
   * @returns `ready` with criteria, `missing` without any, or `failed` when it could not be read
   */
  hasRubric(challengeId: string): Observable<CorrectorRubricStatus> {
    return this.http
      .get<{ criteria?: readonly unknown[] } | null>(rubricPath(challengeId), {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(
        map((rubric): CorrectorRubricStatus =>
          Array.isArray(rubric?.criteria) && rubric.criteria.length > 0 ? 'ready' : 'missing',
        ),
        catchError((error: unknown): Observable<CorrectorRubricStatus> =>
          of(statusOf(error) === 404 ? 'missing' : 'failed'),
        ),
      );
  }
}

/**
 * Status of an HTTP failure, as an `HttpErrorResponse` or as the problem details the interceptors
 * may leave behind.
 * @param error whatever the request threw
 * @returns the status code, or null when it carries none
 */
function statusOf(error: unknown): number | null {
  if (error instanceof HttpErrorResponse) return error.status;
  const problem = (error as { problem?: { status?: number } } | null)?.problem;
  return typeof problem?.status === 'number' ? problem.status : null;
}
