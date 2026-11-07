import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { inject, Injectable, ResourceRef } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import {
  EMPTY,
  Observable,
  catchError,
  expand,
  forkJoin,
  map,
  of,
  reduce,
  switchMap,
  throwError,
} from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { ApiResponse } from '../../../core/models';
import { httpStatusOf } from '../../../core/models/problem-details.model';
import {
  COHORT_PARTICIPANTS_ENDPOINT,
  CohortParticipant,
  CohortParticipantPageResponse,
} from './cohort-participant.models';
import {
  AttemptHistoryQuery,
  AttemptHistoryResponse,
  CourseGradeBreakdown,
  CourseGradeMatrix,
  GRADEBOOK_BREAKDOWN_ENDPOINT,
  GRADEBOOK_MATRIX_ENDPOINT,
  GRADEBOOK_ROADMAP_ENDPOINT,
  GradeBreakdownContext,
  GradebookColumn,
  GradebookContext,
  GradebookRoadmapDto,
  GradebookSnapshot,
  GradebookStudent,
  OWN_ATTEMPT_HISTORY_ENDPOINT,
} from './cohort-grades.models';
import {
  gradebookColumns,
  gradebookScope,
  gradebookStudents,
  gradedColumns,
} from './cohort-grades.view';

/** Page size used to walk the whole cohort roster. */
const ROSTER_PAGE_SIZE = 100;

/** Scope of a grade read in the body of Motor's POST form (at most 200 ids per list). */
interface GradebookScopeBody {
  challengeIds: string[];
  mandatoryChallengeIds?: string[];
}

/**
 * Reads of the cohort gradebook. Motor computes the grades; this service only tells it which
 * challenges the cohort has (Roadmap) and joins the result with the roster (Courses).
 * Every read skips the global error toast: the gradebook page explains failures in place.
 */
@Injectable({ providedIn: 'root' })
export class CohortGradesService {
  private readonly http = inject(HttpGenericService);
  private readonly quiet = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

  /** Gradebook of the cohort; reloads when the context changes. */
  gradebook(
    context: () => GradebookContext | undefined,
  ): ResourceRef<GradebookSnapshot | undefined> {
    return rxResource({
      params: () => ({ context: context() }),
      stream: ({ params }) => (params.context ? this.loadGradebook(params.context) : of(undefined)),
    });
  }

  /** Grade breakdown of one student; reloads when the context changes. */
  breakdown(
    context: () => GradeBreakdownContext | undefined,
  ): ResourceRef<CourseGradeBreakdown | undefined> {
    return rxResource({
      params: () => ({ context: context() }),
      stream: ({ params }) => (params.context ? this.loadBreakdown(params.context) : of(undefined)),
    });
  }

  /**
   * Grade breakdown of one student for the staff view. Motor needs the challenges of the course, so
   * Roadmap is asked first; a cohort without a roadmap has nothing to grade and Motor is not asked,
   * the same rule as the gradebook matrix.
   *
   * @param ref cohort and student; `undefined` keeps the resource idle.
   */
  studentBreakdown(
    ref: () => { cohortId: string; studentId: string } | undefined,
  ): ResourceRef<CourseGradeBreakdown | undefined> {
    return rxResource({
      params: () => ({ ref: ref() }),
      stream: ({ params }) => {
        const target = params.ref;
        if (!target) {
          return of(undefined);
        }
        return this.roadmapColumns(target.cohortId).pipe(
          switchMap(columns =>
            columns.length ? this.loadBreakdown({ ...target, columns }) : of(undefined),
          ),
        );
      },
    });
  }

  /** Own course history; Motor resolves the student from the authenticated session. */
  ownBreakdown(
    cohortId: () => string | undefined,
  ): HttpResourceRef<CourseGradeBreakdown | undefined> {
    return this.http.resource<CourseGradeBreakdown>(() => {
      const id = cohortId();
      return id
        ? {
            url: `/engine-challenge/courses/${encodeURIComponent(id)}/students/me/grade/breakdown`,
            context: this.quiet(),
          }
        : undefined;
    });
  }

  /**
   * One page of the own attempt history ("Mis intentos"), filtered and sorted by Motor. Refetches
   * whenever a signal read by `query` changes. Query keys travel in snake_case because the case
   * converter only rewrites bodies; empty search and undefined filters are not sent. The page shows
   * `error()` itself, so the request is quiet.
   */
  ownAttemptHistory(
    query: () => AttemptHistoryQuery | undefined,
  ): HttpResourceRef<AttemptHistoryResponse | undefined> {
    return this.http.resource<AttemptHistoryResponse>(() => {
      const current = query();
      if (!current?.courseId) {
        return undefined;
      }
      const params: Record<string, string | number> = {
        page: current.page,
        page_size: current.pageSize,
      };
      const search = current.search?.trim();
      if (search) {
        params['search'] = search;
      }
      if (current.state) {
        params['state'] = current.state;
      }
      if (current.type) {
        params['type'] = current.type;
      }
      if (current.challengeId) {
        params['challenge_id'] = current.challengeId;
      }
      return {
        url: OWN_ATTEMPT_HISTORY_ENDPOINT.replace(
          '{cohortId}',
          encodeURIComponent(current.courseId),
        ),
        params,
        context: this.quiet(),
      };
    });
  }

  /**
   * Roadmap and roster in parallel, then the whole cohort matrix in one request. The matrix is
   * never narrowed to a group: obligatoriness is course-wide and the group filter is local.
   */
  loadGradebook(context: GradebookContext): Observable<GradebookSnapshot> {
    return forkJoin({
      columns: this.roadmapColumns(context.cohortId),
      students: this.students(context.cohortId),
    }).pipe(
      switchMap(({ columns, students }) =>
        this.matrix(context.cohortId, columns).pipe(
          map(matrix => ({
            columns: gradedColumns(columns, matrix),
            students,
            matrix,
          })),
        ),
      ),
    );
  }

  loadBreakdown(context: GradeBreakdownContext): Observable<CourseGradeBreakdown> {
    const endpoint = GRADEBOOK_BREAKDOWN_ENDPOINT.replace(
      '{cohortId}',
      encodeURIComponent(context.cohortId),
    ).replace('{studentId}', encodeURIComponent(context.studentId));
    return this.http.post<CourseGradeBreakdown>(endpoint, this.scopeBody(context.columns), {
      context: this.quiet(),
    });
  }

  /** A cohort without a roadmap answers 404: it simply has no challenge columns yet. */
  private roadmapColumns(cohortId: string): Observable<GradebookColumn[]> {
    const endpoint = GRADEBOOK_ROADMAP_ENDPOINT.replace('{cohortId}', encodeURIComponent(cohortId));
    return this.http
      .get<ApiResponse<GradebookRoadmapDto>>(endpoint, { context: this.quiet() })
      .pipe(
        map(response => gradebookColumns(response.data)),
        // The interceptor rethrows a problem answer as an `ApiError`: read the status from either.
        catchError((error: unknown) =>
          httpStatusOf(error) === 404 ? of([]) : throwError(() => error),
        ),
      );
  }

  /** Without challenges there is nothing to grade, so Motor is not asked. */
  private matrix(
    cohortId: string,
    columns: GradebookColumn[],
  ): Observable<CourseGradeMatrix | null> {
    if (!columns.length) {
      return of(null);
    }
    const endpoint = GRADEBOOK_MATRIX_ENDPOINT.replace('{cohortId}', encodeURIComponent(cohortId));
    return this.http.post<CourseGradeMatrix>(endpoint, this.scopeBody(columns), {
      context: this.quiet(),
    });
  }

  /**
   * The scope travels in the body of Motor's read-only POST form. In the query string every challenge
   * adds an id (twice when it is mandatory), so a course with a few dozen challenges built a URL the
   * Gateway rejects with 414. The case converter turns the keys into snake_case.
   */
  private scopeBody(columns: GradebookColumn[]): GradebookScopeBody {
    const scope = gradebookScope(columns);
    return scope.mandatoryChallengeIds.length
      ? { challengeIds: scope.challengeIds, mandatoryChallengeIds: scope.mandatoryChallengeIds }
      : { challengeIds: scope.challengeIds };
  }

  private students(cohortId: string): Observable<GradebookStudent[]> {
    const endpoint = COHORT_PARTICIPANTS_ENDPOINT.replace(
      '{cohortId}',
      encodeURIComponent(cohortId),
    );
    const page = (index: number): Observable<CohortParticipantPageResponse> =>
      this.http
        .get<CohortParticipantPageResponse>(endpoint, {
          params: { role: 'STUDENT', page: index, size: ROSTER_PAGE_SIZE },
          context: this.quiet(),
        })
        .pipe(
          map(result => {
            if (
              result.page !== index ||
              !Number.isInteger(result.totalPages) ||
              result.totalPages < 0 ||
              !Array.isArray(result.content) ||
              (result.content.length === 0 && index + 1 < result.totalPages)
            ) {
              throw new Error('Invalid pagination from ' + endpoint);
            }
            return result;
          }),
        );
    return page(0).pipe(
      expand(result => (result.page + 1 < result.totalPages ? page(result.page + 1) : EMPTY), 1),
      reduce((all: CohortParticipant[], result) => all.concat(result.content), []),
      map(gradebookStudents),
    );
  }
}

/** Body of the Motor grade reads; the case converter sends it in snake_case. */
interface GradebookScopeBody {
  challengeIds: string[];
  mandatoryChallengeIds?: string[];
}
