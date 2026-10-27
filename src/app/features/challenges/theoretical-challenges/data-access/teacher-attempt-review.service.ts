import type { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { skipErrorToast } from '../../../../core/interceptors/auth.interceptor';

import {
  GradeRectification,
  TeacherAttemptReview,
  TotalGradeRequest,
  TotalGradeResponse,
  rectificationsEndpoint,
  teacherReviewEndpoint,
  totalGradeEndpoint,
} from './teacher-attempt-review';

/**
 * The professor's read and rectify calls for one delivered attempt. The per-question change goes
 * through `ManualCorrectionService.settle` (`POST /corrections/{id}`), which already sends the
 * optional reason. Every error is left to the page, which shows it next to its field.
 */
@Injectable({ providedIn: 'root' })
export class TeacherAttemptReviewService {
  private readonly http = inject(HttpGenericService);

  /**
   * The professor's view of an attempt. It reloads when the attempt changes.
   * @param attemptId the attempt of the route; the request waits while it is empty
   * @returns the resource with the review
   */
  review(attemptId: () => string): HttpResourceRef<TeacherAttemptReview | undefined> {
    return this.http.resource<TeacherAttemptReview>(() => {
      const id = attemptId();
      return id ? teacherReviewEndpoint(id) : undefined;
    });
  }

  /**
   * The history of grade changes of an evaluation (`origin`, previous and new grade, reason).
   * @param evaluationId the evaluation, once the review has told it; the request waits until then
   * @returns the resource with the history, oldest first as the backend sends it
   */
  rectifications(
    evaluationId: () => string | null | undefined,
  ): HttpResourceRef<GradeRectification[] | undefined> {
    return this.http.resource<GradeRectification[]>(() => {
      const id = evaluationId();
      return id ? rectificationsEndpoint(id) : undefined;
    });
  }

  /**
   * Sets the total grade of an evaluation by hand (`POST /corrections/{id}/total-grade`). A blank
   * reason is left out: it is optional. The page shows the error next to the field it names.
   * @param evaluationId the evaluation
   * @param grade the total, on 100
   * @param reason what the change is about, optional, at most 2000 characters
   * @returns the grade in force and whether it changed
   */
  setTotalGrade(
    evaluationId: string,
    grade: number,
    reason?: string | null,
  ): Observable<TotalGradeResponse> {
    const trimmed = reason?.trim() ?? '';
    const body: TotalGradeRequest = trimmed ? { grade, reason: trimmed } : { grade };
    return this.http.post<TotalGradeResponse, TotalGradeRequest>(
      totalGradeEndpoint(evaluationId),
      body,
      { context: skipErrorToast() },
    );
  }
}
