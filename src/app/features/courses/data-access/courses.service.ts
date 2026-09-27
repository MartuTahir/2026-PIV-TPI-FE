import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';

import { HttpGenericService } from '../../../core/http';

import {
  CourseBaseResponse,
  CreateCourseBaseRequest,
  InstitutionResponse,
} from './course-base.models';
import { CohortMembershipResponse, CourseCohortDetail } from './cohort-detail.models';
import { CohortStatus, CourseCohortPageResponse, MembershipRole } from './course-cohort.models';
import {
  CourseCohortProfessorItem,
  CourseCohortProfessorPageResponse,
  InviteProfessorRequest,
} from './professor-assignment.models';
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
   * The search term is matched against the student number and the institutional
   * email, so one field can look a student up by either one.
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

  /**
   * Retrieves detailed information of a course cohort by its ID.
   * Includes fallback to /course-cohorts/me if the direct /course-cohorts/{id} endpoint
   * is not yet available in the backend environment.
   */
  getCohortById(id: string): Observable<CourseCohortDetail> {
    return this.httpService.get<CourseCohortDetail>(`/course/course-cohorts/${id}`).pipe(
      catchError(() => {
        // Fallback for tpi-course environments where GET /course-cohorts/{id} (US-07)
        // is not yet merged: look up within professor's cohorts (/me).
        return this.httpService
          .get<CourseCohortPageResponse>(`/course/course-cohorts/me?size=100`)
          .pipe(
            map(page => {
              const match = page.content.find(c => c.id === id);
              if (!match) {
                throw new Error('Cohorte no encontrada.');
              }
              return {
                id: match.id,
                courseBaseId: '',
                courseBaseName: match.courseBaseName,
                status: match.status,
                startDate: match.startDate,
                endDate: match.endDate,
                professorRole: match.professorRole,
                invitationCode: match.invitationCode,
              } satisfies CourseCohortDetail;
            }),
          );
      }),
    );
  }

  /**
   * Resolves the authenticated user's role and membership permissions for a cohort.
   * Includes fallback deriving permissions from the cohort data when running against
   * tpi-course which does not expose a dedicated /membership endpoint.
   */
  getMembership(id: string): Observable<CohortMembershipResponse> {
    return this.httpService
      .get<CohortMembershipResponse>(`/course/course-cohorts/${id}/membership`)
      .pipe(
        catchError(() => {
          return this.getCohortById(id).pipe(
            map(cohort => {
              const role = cohort.professorRole ?? MembershipRole.Professor;
              const isReadOnly = role === MembershipRole.ReadOnlyProfessor;
              const isManager = role === MembershipRole.Manager;
              return {
                courseCohortId: id,
                role: isManager
                  ? MembershipRole.Manager
                  : isReadOnly
                    ? MembershipRole.ReadOnlyProfessor
                    : MembershipRole.Professor,
                canRead: true,
                canWrite: !isReadOnly,
              } satisfies CohortMembershipResponse;
            }),
          );
        }),
      );
  }

  /**
   * Declarative query resource listing the professors already assigned to a
   * course cohort. The cohort id signal drives automatic re-fetches on navigation.
   * @param courseCohortId Signal returning the cohort identifier (or undefined).
   */
  listCourseCohortProfessors(
    courseCohortId: () => string | undefined,
  ): HttpResourceRef<CourseCohortProfessorPageResponse | undefined> {
    return this.httpService.resource<CourseCohortProfessorPageResponse>(() => {
      const id = courseCohortId?.();
      if (!id) {
        return undefined;
      }
      return `/course/course-cohorts/${id}/professors?page=0&size=20&sort=professorId,asc`;
    });
  }

  /**
   * Assigns a user as professor (write or read-only) to a course cohort.
   * @param courseCohortId Identifier of the course cohort to assign the professor to.
   * @param payload Contains the user id and the professor role to grant.
   */
  inviteProfessor(
    courseCohortId: string,
    payload: InviteProfessorRequest,
  ): Observable<CourseCohortProfessorItem> {
    // Note: serializing payload to JSON text bypasses snake_case conversion in caseConverterInterceptor.
    return this.httpService.post<CourseCohortProfessorItem, string>(
      `/course/course-cohorts/${courseCohortId}/professors`,
      JSON.stringify(payload),
      { headers: { 'Content-Type': 'application/json' } },
    );
  }
}
