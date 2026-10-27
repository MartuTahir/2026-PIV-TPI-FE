import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { skipErrorToast } from '../../../../core/http';
import { HttpGenericService } from '../../../../core/http/http-generic.service';

/**
 * One active enrollment of the authenticated student (`GET /course/enrollments/me`).
 * `cohortId` is the `courseId` Accounting and Roadmap use. Course returns the array
 * as-is, without the `ApiResponse<T>` envelope.
 */
export interface BackendCourseEnrollment {
  enrollmentId: string;
  cohortId: string;
  courseBaseName: string;
  courseBaseDescription: string | null;
  /** e.g. `ACTIVE`. */
  cohortStatus: string;
  /** ISO date (`yyyy-MM-dd`). */
  startDate: string;
  /** ISO date (`yyyy-MM-dd`). */
  endDate: string;
  enrollmentStatus: string;
  enrolledDatetime: string;
}

/**
 * Enrollments path of the Course microservice, relative to `environment.apiUrl`
 * (gateway prefix `/api/course`, without a version segment).
 */
export const MY_ENROLLMENTS_ENDPOINT = '/course/enrollments/me';

/**
 * Reads the courses of the authenticated student from Course (Tema 02). STUDENT only;
 * the student comes from the session, so it takes no identifier.
 */
@Injectable({ providedIn: 'root' })
export class CourseEnrollmentsApiService {
  private readonly http = inject(HttpGenericService);

  /** Active enrollments of the authenticated student, with the course name. */
  getMyEnrollments(context?: HttpContext): Observable<BackendCourseEnrollment[]> {
    return this.http.get<BackendCourseEnrollment[]>(
      MY_ENROLLMENTS_ENDPOINT,
      context ? { context } : undefined,
    );
  }

  /**
   * Signal-based query of the active enrollments; skips the call while `enabled` is false
   * (nobody signed in). Must be called in an injection context. Quiet on failure: the
   * economy screens show their own load error with a retry.
   */
  myEnrollmentsResource(
    enabled: () => boolean,
  ): HttpResourceRef<BackendCourseEnrollment[] | undefined> {
    return this.http.resource<BackendCourseEnrollment[]>(() =>
      enabled() ? { url: MY_ENROLLMENTS_ENDPOINT, context: skipErrorToast() } : undefined,
    );
  }
}
