import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';

import {
  AttemptResult,
  DraftSaved,
  SaveDraftRequest,
  StudentAnswer,
  StudentContent,
} from './student-attempt.models';

/** API path of the attempts the engine opens for the student (HU65). */
export const ATTEMPTS_PATH = '/theoretical-challenge/attempts';

/**
 * Builds the endpoint of one attempt resource.
 * @param attemptId the attempt the engine opened
 * @param resource  `student-view`, `draft`, `submit` or `result`
 * @returns the endpoint
 */
export const attemptEndpoint = (attemptId: string, resource: string): string =>
  `${ATTEMPTS_PATH}/${attemptId}/${resource}`;

/**
 * The student's side of an attempt (HU61, HU62): reading the questions,
 * autosaving the draft, submitting and reading the grade. Every call is
 * authorized by the attempt itself, which the engine opened for this student.
 */
@Injectable({ providedIn: 'root' })
export class StudentAttemptService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * The questions of the attempt, without correction keys.
   * @param attemptId the attempt
   * @returns the student view
   */
  view(attemptId: string): Observable<StudentContent> {
    return this.httpService.get<StudentContent>(attemptEndpoint(attemptId, 'student-view'));
  }

  /**
   * Replaces the whole draft with the current answers.
   * @param attemptId the attempt
   * @param answers   every answered question
   * @returns when it was saved
   */
  saveDraft(attemptId: string, answers: readonly StudentAnswer[]): Observable<DraftSaved> {
    return this.httpService.put<DraftSaved, SaveDraftRequest>(attemptEndpoint(attemptId, 'draft'), {
      answers: [...answers],
    });
  }

  /**
   * Submits the attempt; submitting twice returns the same result.
   * @param attemptId the attempt
   * @returns the submitted attempt, with its grade when it grades itself
   */
  submit(attemptId: string): Observable<AttemptResult> {
    return this.httpService.post<AttemptResult, Record<string, never>>(
      attemptEndpoint(attemptId, 'submit'),
      {},
    );
  }

  /**
   * Whether the attempt was already submitted, and its grade.
   * @param attemptId the attempt
   * @returns the attempt state
   */
  result(attemptId: string): Observable<AttemptResult> {
    return this.httpService.get<AttemptResult>(attemptEndpoint(attemptId, 'result'));
  }
}
