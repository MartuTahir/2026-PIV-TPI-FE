import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { EvaluationFormResponse, PendingSurvey, SubmitSurveyRequest } from './survey.models';

/** Pending surveys of the signed-in student. */
const PENDING_SURVEYS_URL = '/course/students/me/pending-surveys';

/** The survey screens show their own error for these calls, so the global toast stays quiet. */
function screenHandledErrors(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

/**
 * Data access service for Academic Evaluation and NPS Surveys.
 * Manages survey form loading, response submission, and pending survey blocking state.
 */
@Injectable({ providedIn: 'root' })
export class SurveysService {
  private readonly httpService = inject(HttpGenericService);

  /** Active list of pending surveys for the current student. */
  readonly pendingSurveys = signal<PendingSurvey[]>([]);

  /** Whether the student currently has at least one pending survey blocking progression. */
  readonly hasPendingSurveys = computed(() => this.pendingSurveys().length > 0);

  /**
   * Retrieves the list of pending surveys for the authenticated student. Quiet: the guard runs it
   * on every navigation and lets the student through on a failure, and the screens that list the
   * surveys show their own error, so a failure must not toast.
   */
  getPendingSurveys(): Observable<PendingSurvey[]> {
    return this.httpService.get<PendingSurvey[]>(PENDING_SURVEYS_URL, {
      context: skipErrorToast(),
    });
  }

  /**
   * Pending surveys of the student as a resource, for a screen that lists them: quiet like
   * {@link getPendingSurveys}, since the screen shows its own error. The screen hands what it
   * read to {@link pendingSurveys} with {@link keepPendingSurveys}.
   */
  pendingSurveysResource(): HttpResourceRef<PendingSurvey[] | undefined> {
    return this.httpService.resource<PendingSurvey[]>(() => ({
      url: PENDING_SURVEYS_URL,
      context: skipErrorToast(),
    }));
  }

  /**
   * Keeps the pending surveys a screen read, as {@link refreshPendingSurveys} does.
   * @param surveys the pending surveys of the student
   */
  keepPendingSurveys(surveys: readonly PendingSurvey[]): void {
    this.pendingSurveys.set([...surveys]);
  }

  /**
   * Refreshes the cached pending surveys signal from the backend.
   * Preserves errors and does NOT fail open when the backend request fails.
   */
  refreshPendingSurveys(): Observable<PendingSurvey[]> {
    return this.getPendingSurveys().pipe(tap(surveys => this.pendingSurveys.set(surveys ?? [])));
  }

  /**
   * Retrieves the complete evaluation form for a specific archived cohort.
   *
   * @param cohortId identifier of the archived course cohort
   */
  getSurveyForm(cohortId: string): Observable<EvaluationFormResponse> {
    return this.httpService.get<EvaluationFormResponse>(
      `/course/course-cohorts/${cohortId}/survey`,
      { context: screenHandledErrors() },
    );
  }

  /**
   * Evaluation form of a cohort as a resource; it loads while `cohortId` returns an id.
   *
   * @param cohortId identifier of the archived course cohort, or undefined to stay idle
   */
  surveyForm(
    cohortId: () => string | undefined,
  ): HttpResourceRef<EvaluationFormResponse | undefined> {
    return this.httpService.resource<EvaluationFormResponse>(() => {
      const id = cohortId();
      return id
        ? { url: `/course/course-cohorts/${id}/survey`, context: screenHandledErrors() }
        : undefined;
    });
  }

  /**
   * Submits anonymous survey responses for a cohort.
   *
   * @param cohortId identifier of the course cohort
   * @param payload collection of question answers
   */
  submitResponses(cohortId: string, payload: SubmitSurveyRequest): Observable<void> {
    return this.httpService
      .post<void>(`/course/course-cohorts/${cohortId}/survey/responses`, payload, {
        context: screenHandledErrors(),
      })
      .pipe(
        tap(() => {
          this.pendingSurveys.update(current => current.filter(s => s.cohortId !== cohortId));
        }),
      );
  }

  /**
   * Clears the pending surveys state.
   */
  clearPendingSurveys(): void {
    this.pendingSurveys.set([]);
  }
}
