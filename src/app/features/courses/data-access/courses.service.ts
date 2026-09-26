import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import {
  CourseBaseResponse,
  CourseCohortResponse,
  CreateCourseBaseRequest,
  CreateCourseCohortRequest,
  InstitutionResponse,
} from './course-base.models';
import { CohortMembershipResponse, CourseCohortDetail } from './cohort-detail.models';
import { CohortStatus, CourseCohortPageResponse } from './course-cohort.models';

/**
 * Example data-access service for the Courses feature.
 *
 * This is intentionally a minimal scaffolding example. Replace the
 * placeholder endpoint and add real typed models once the actual API
 * contract for this feature is defined.
 */
@Injectable({ providedIn: 'root' })
export class CoursesService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Example reactive query using httpResource. Replace '/v1/courses'
   * with the real endpoint when it exists.
   */
  readonly items = this.httpService.resource<unknown[]>(() => '/v1/courses');

  /** Retrieves the active Institution used to create Course Bases. */
  getInstitutionByName(name: string): Observable<InstitutionResponse> {
    return this.httpService.get<InstitutionResponse>('/course/institution', { params: { name } });
  }

  /** Retrieves the list of active Course Bases for a given institution. */
  getCourseBasesByInstitution(institutionId: string): Observable<CourseBaseResponse[]> {
    return this.httpService.get<CourseBaseResponse[]>(
      `/course/course-base/institution/${institutionId}`,
    );
  }

  /** Creates a Course Base in the courses microservice. */
  createCourseBase(payload: CreateCourseBaseRequest): Observable<CourseBaseResponse> {
    // Note: serializing payload to JSON text bypasses snake_case conversion in caseConverterInterceptor until API contract agrees.
    return this.httpService.post<CourseBaseResponse, string>(
      '/course/course-base',
      JSON.stringify(payload),
      { headers: { 'Content-Type': 'application/json' } },
    );
  }

  /** Creates a Course Cohort in the courses microservice. */
  createCourseCohort(payload: CreateCourseCohortRequest): Observable<CourseCohortResponse> {
    const cleanPayload: CreateCourseCohortRequest = {
      courseBaseId: payload.courseBaseId,
      startDate: payload.startDate,
      endDate: payload.endDate,
      ...(payload.professorId ? { professorId: payload.professorId } : {}),
      ...(payload.professorIds && payload.professorIds.length > 0
        ? { professorIds: payload.professorIds }
        : {}),
      ...(payload.settings ? { settings: payload.settings } : {}),
    };
    return this.httpService.post<CourseCohortResponse, string>(
      '/course/course-cohorts',
      JSON.stringify(cleanPayload),
      { headers: { 'Content-Type': 'application/json' } },
    );
  }

  /** Regenerates the invitation code for an active or draft Course Cohort. */
  regenerateInvitationCode(cohortId: string): Observable<CourseCohortResponse> {
    return this.httpService.post<CourseCohortResponse, Record<string, never>>(
      `/course/course-cohorts/${cohortId}/invitation-code`,
      {},
    );
  }

  /** Logically deactivates a Course Cohort. */
  deactivateCourseCohort(cohortId: string): Observable<void> {
    return this.httpService.patch<void>(`/course/course-cohorts/${cohortId}/deactivate`, {});
  }

  /**
   * Retrieves available professors for cohort assignment.
   * Queries the User/Identity microservice via the API gateway with mock fallback.
   */
  getProfessors(): Observable<{ id: string; name: string; email?: string; role?: string }[]> {
    return this.httpService
      .get<{ id: string; name: string; email?: string; role?: string }[]>('/users/professors', {
        params: { role: 'professor' },
      })
      .pipe(
        catchError(() =>
          of([
            {
              id: '2db91e4f-a408-4b4f-85ec-a68804984cad',
              name: 'Prof. Casamayor',
              email: 'casamayor@utn.edu.ar',
            },
            {
              id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
              name: 'Prof. Almada',
              email: 'almada@utn.edu.ar',
            },
          ]),
        ),
      );
  }

  /**
   * Declarative query resource to fetch cohorts associated with the authenticated professor.
   * Dynamically tracks signal reads for status, page, and size.
   */
  getMyCohortsResource(
    statusSignal?: () => CohortStatus | 'ALL' | null | undefined,
    pageSignal?: () => number,
    sizeSignal?: () => number,
  ): HttpResourceRef<CourseCohortPageResponse | undefined> {
    return this.httpService.resource<CourseCohortPageResponse>(() => {
      const status = statusSignal?.();
      const page = pageSignal?.() ?? 0;
      const size = sizeSignal?.() ?? 10;
      const params = new URLSearchParams();
      params.set('page', page.toString());
      params.set('size', size.toString());
      if (status && status !== 'ALL') {
        params.set('status', status);
      }
      return `/course/course-cohorts/me?${params.toString()}`;
    });
  }

  /**
   * Retrieves detailed information of a course cohort by its ID.
   */
  getCohortById(id: string): Observable<CourseCohortDetail> {
    return this.httpService.get<CourseCohortDetail>(`/course/course-cohorts/${id}`);
  }

  /**
   * Resolves the authenticated user's role and membership permissions for a cohort.
   */
  getMembership(id: string): Observable<CohortMembershipResponse> {
    return this.httpService.get<CohortMembershipResponse>(
      `/course/course-cohorts/${id}/membership`,
    );
  }
}
