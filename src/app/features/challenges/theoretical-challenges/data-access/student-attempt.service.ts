import { Injectable, inject } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST, skipErrorToast } from '../../../../core/interceptors/auth.interceptor';
import { AttemptReviewFeedback } from './attempt-review.models';
import { MyAttemptsWirePage } from '../../data-access/my-attempts.models';

import { pollEngineClosure } from './engine-closure';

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
 * @param resource  `student-view`, `draft`, `submit`, `result` or `review`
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
   * The questions of the attempt, without correction keys. The attempt and review pages show a
   * failed load in their own callout, so it raises no global toast.
   * @param attemptId the attempt
   * @returns the student view
   */
  view(attemptId: string): Observable<StudentContent> {
    return this.httpService.get<StudentContent>(attemptEndpoint(attemptId, 'student-view'), {
      context: skipErrorToast(),
    });
  }

  /**
   * The review of a submitted attempt (HU74). The review screen reads only the feedback of the
   * professor from it (HU121), and it still opens without it, so a failure here raises no toast.
   * @param attemptId the attempt
   * @returns the review as the back sends it
   */
  review(attemptId: string): Observable<AttemptReviewFeedback> {
    return this.httpService.get<AttemptReviewFeedback>(attemptEndpoint(attemptId, 'review'), {
      context: skipErrorToast(),
    });
  }

  /**
   * Replaces the whole draft with the current answers. The attempt page shows its own save error,
   * so the global toast stays quiet (it would also repeat on every autosave).
   * @param attemptId the attempt
   * @param answers   every answered question
   * @returns when it was saved
   */
  saveDraft(attemptId: string, answers: readonly StudentAnswer[]): Observable<DraftSaved> {
    return this.httpService.put<DraftSaved, SaveDraftRequest>(
      attemptEndpoint(attemptId, 'draft'),
      { answers: [...answers] },
      { context: skipErrorToast() },
    );
  }

  /**
   * Sends a bounded batch of facts observed while answering an attempt. A lost batch must not
   * interrupt the student, so its errors never raise the global toast.
   */
  sendTelemetry(attemptId: string, events: readonly unknown[]): Observable<{ accepted: number }> {
    return this.httpService.post<{ accepted: number }, { events: readonly unknown[] }>(
      attemptEndpoint(attemptId, 'telemetry'),
      { events },
      { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
    );
  }

  /**
   * Submits the attempt; submitting twice returns the same result. The attempt page shows its own
   * submit error, so the global toast stays quiet.
   * @param attemptId the attempt
   * @returns the submitted attempt, with its grade when it grades itself
   */
  submit(attemptId: string): Observable<AttemptResult> {
    return this.httpService.post<AttemptResult, Record<string, never>>(
      attemptEndpoint(attemptId, 'submit'),
      {},
      { context: skipErrorToast() },
    );
  }

  /**
   * Whether the attempt was already submitted, and its grade. Read on load (the pages show a
   * failure in their callout) and polled while the engine closes the attempt (HU102), where a toast
   * per failed round would pile up: it never raises the global toast.
   * @param attemptId the attempt
   * @returns the attempt state
   */
  result(attemptId: string): Observable<AttemptResult> {
    return this.httpService.get<AttemptResult>(attemptEndpoint(attemptId, 'result'), {
      context: skipErrorToast(),
    });
  }

  /**
   * HU102: the results of the attempt while the engine closes it at time up, until it is closed
   * (see {@link pollEngineClosure}).
   * @param attemptId the attempt
   * @returns the results, the closing one last
   */
  awaitEngineClosure(attemptId: string): Observable<AttemptResult> {
    return pollEngineClosure(() => this.result(attemptId));
  }

  /**
   * The title of the challenge the attempt belongs to. Neither our view nor the attempt carries it:
   * it comes from the engine's list of the student's own theoretical attempts (newest first, so the
   * attempt being answered is on the first page).
   * The title is only the heading and the page keeps the generic one on a failure, so the read
   * raises no global toast in the middle of an exam.
   * @param attemptId the attempt
   * @returns the title, or null when the engine does not list the attempt
   */
  challengeTitle(attemptId: string): Observable<string | null> {
    return this.httpService
      .get<MyAttemptsWirePage>(
        `/engine-challenge/attempts/me?page=0&size=${OWN_ATTEMPTS_PAGE}&type=THEORETICAL`,
        { context: skipErrorToast() },
      )
      .pipe(
        map(
          page =>
            page.content.find(attempt => attempt.detail.attemptId === attemptId)?.title ?? null,
        ),
      );
  }
}

/** The largest page of the engine's own attempts (`MAX_OWN_ATTEMPTS_PAGE_SIZE`). */
const OWN_ATTEMPTS_PAGE = 48;
