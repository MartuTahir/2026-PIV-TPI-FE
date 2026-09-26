import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import {
  CourseBaseResponse,
  CreateCourseBaseRequest,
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

  /** Retrieves the active Institution used to create Course Bases. */
  getInstitutionByName(name: string): Observable<InstitutionResponse> {
    return this.httpService.get<InstitutionResponse>('/course/institution', { params: { name } });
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
