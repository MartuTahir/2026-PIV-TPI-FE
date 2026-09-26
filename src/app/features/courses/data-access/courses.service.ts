import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, throwError } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import {
  CourseBaseResponse,
  CreateCourseBaseRequest,
  InstitutionResponse,
} from './course-base.models';
import { CohortStatus, CourseCohortPageResponse } from './course-cohort.models';
import {
  COHORT_ROSTER_ENDPOINT,
  COHORT_ROSTER_EXPORT_ENDPOINT,
  CohortRosterPageResponse,
} from './roster.models';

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
   * Declarative query resource to fetch the official roster of a cohort.
   * Dynamically tracks signal reads for cohort id, search term, page, and size.
   * The endpoint is a pending backend contract (BE-5 dependency).
   */
  getCohortRosterResource(
    cohortId: () => string | null | undefined,
    search: () => string,
    page: () => number,
    size: () => number,
  ): HttpResourceRef<CohortRosterPageResponse | undefined> {
    return this.httpService.resource<CohortRosterPageResponse>(() => {
      const id = cohortId();
      if (!id) {
        return '';
      }
      const params = new URLSearchParams();
      params.set('page', page().toString());
      params.set('size', size().toString());
      const query = search().trim();
      if (query) {
        params.set('search', query);
      }
      return `${COHORT_ROSTER_ENDPOINT.replace('{cohortId}', encodeURIComponent(id))}?${params.toString()}`;
    });
  }

  /**
   * Downloads the full official roster as a CSV file.
   * The backend generates the CSV payload from a dedicated export endpoint,
   * so no client-side pagination or serialization is required.
   */
  exportCohortRosterCsv(cohortId: string): Observable<Blob> {
    if (!cohortId) {
      return throwError(() => new Error('Falta el identificador de la cohorte.'));
    }
    return this.httpService.getBlob(
      COHORT_ROSTER_EXPORT_ENDPOINT.replace('{cohortId}', encodeURIComponent(cohortId)),
    );
  }
}
