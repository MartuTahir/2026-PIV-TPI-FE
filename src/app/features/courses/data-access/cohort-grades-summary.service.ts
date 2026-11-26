import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Observable, catchError, forkJoin, map, of, switchMap, throwError } from 'rxjs';

import { HttpGenericService, readOnlyRequest } from '../../../core/http';
import { skipErrorToast } from '../../../core/interceptors/auth.interceptor';
import { httpStatusOf } from '../../../core/models/problem-details.model';
import { CohortGradesService } from './cohort-grades.service';
import { GradebookColumn } from './cohort-grades.models';
import { gradebookRows, gradebookScope } from './cohort-grades.view';
import {
  CourseGradesSummaryView,
  EngineGradesSummaryDto,
  GradesSummaryGradebook,
} from './cohort-grades-summary.models';
import { HEATMAP_PAGE_SIZE, emptySummary, summaryFromEngine } from './cohort-grades-summary.view';

/** What the grades section of the summary needs: the summary and the grades per student. */
export interface CohortGradesSummaryData {
  summary: CourseGradesSummaryView;
  /** Per student, which the summary does not answer: the first page of the gradebook. */
  gradebook: GradesSummaryGradebook;
}

/** The summary of the cohort with the challenges of its roadmap, for the submissions page. */
export interface CohortSubmissionsData {
  summary: CourseGradesSummaryView;
  columns: GradebookColumn[];
}

const summaryEndpoint = (cohortId: string): string =>
  `/engine-challenge/courses/${encodeURIComponent(cohortId)}/grades/summary`;

/**
 * Scope of the summary in the body of Motor's POST form (at most 200 ids per list). The case
 * converter turns the keys into snake_case.
 */
interface SummaryScopeBody {
  challengeIds: string[];
  mandatoryChallengeIds?: string[];
}

/** Statuses that mean the POST form is not served here, so the GET form is asked instead. */
const POST_FORM_UNSUPPORTED_STATUSES: ReadonlySet<number> = new Set([404, 405, 501]);

/**
 * Reads the grades summary of a cohort from Motor's aggregate (`grades/summary`): Motor adds up the
 * whole cohort, so the browser asks for the challenges of the roadmap and the number of enrolled
 * students (the denominator of who has not started) and draws what comes back. Permissions are
 * checked by the endpoints behind it (`engine-challenge.grade-roster.read` and the roadmap and
 * roster reads).
 *
 * The queries are `rxResource`s that read nothing while the cohort id is `undefined`. They must be
 * created in an injection context.
 */
@Injectable({ providedIn: 'root' })
export class CohortGradesSummaryService {
  private readonly grades = inject(CohortGradesService);
  private readonly http = inject(HttpGenericService);

  /**
   * @param cohortId id of the cohort, or `undefined` while it is not ready to be read.
   */
  summaryResource(
    cohortId: () => string | undefined,
  ): ResourceRef<CohortGradesSummaryData | undefined> {
    return rxResource({
      params: () => cohortId(),
      stream: ({ params: id }) =>
        id
          ? forkJoin({
              read: this.engineSummary(id),
              page: this.grades.loadGradebookPage({
                cohortId: id,
                page: 0,
                size: HEATMAP_PAGE_SIZE,
              }),
            }).pipe(
              map(({ read, page }) => ({
                summary: read.summary,
                gradebook: {
                  columns: page.columns,
                  rows: gradebookRows(page.students, page.columns, page.matrix),
                  total: page.pagination.totalElements,
                },
              })),
            )
          : of(undefined),
    });
  }

  /**
   * The summary and the roadmap columns of the cohort, without the grades of each student: what the
   * Entregas page needs to list its challenges.
   *
   * @param cohortId id of the cohort, or `undefined` while it is not ready to be read.
   */
  submissionsResource(
    cohortId: () => string | undefined,
  ): ResourceRef<CohortSubmissionsData | undefined> {
    return rxResource({
      params: () => cohortId(),
      stream: ({ params: id }) => (id ? this.engineSummary(id) : of(undefined)),
    });
  }

  /**
   * Roadmap columns and enrolled students first, then Motor's aggregate for exactly those
   * challenges. A cohort without challenges has nothing to grade and Motor is not asked.
   */
  private engineSummary(cohortId: string): Observable<CohortSubmissionsData> {
    return forkJoin({
      columns: this.grades.pagedRoadmapColumns(cohortId),
      enrolled: this.grades
        .rosterPage({ cohortId, page: 0, size: 1 })
        .pipe(map(roster => roster.totalElements)),
    }).pipe(
      switchMap(({ columns, enrolled }) => {
        if (!columns.length) {
          return of({ summary: emptySummary(cohortId, enrolled), columns });
        }
        return this.readEngineSummary(cohortId, columns, enrolled).pipe(
          map(dto => ({ summary: summaryFromEngine(cohortId, dto), columns })),
        );
      }),
    );
  }

  /**
   * Motor's aggregate with the scope in the body of its read-only POST form. In the query string
   * every challenge adds an id of 36 characters (twice when it is mandatory), so a course with a few
   * dozen challenges built a URL the Gateway rejects with 414. `enrolled_count` stays in the URL,
   * where Motor reads it in both forms.
   *
   * A Motor older than the POST form (before 3.1.0) answers 405, and a Gateway or an older
   * deployment may refuse the unknown POST with 404 or 501: then the GET form is asked, which
   * still serves a course small enough for the URL. Any other error is reported as it is. Drop the
   * fallback once every Motor has the form.
   */
  private readEngineSummary(
    cohortId: string,
    columns: GradebookColumn[],
    enrolled: number,
  ): Observable<EngineGradesSummaryDto> {
    const scope = gradebookScope(columns);
    const mandatory = scope.mandatoryChallengeIds.length > 0;
    const body: SummaryScopeBody = {
      challengeIds: scope.challengeIds,
      ...(mandatory ? { mandatoryChallengeIds: scope.mandatoryChallengeIds } : {}),
    };
    return this.http
      .post<EngineGradesSummaryDto, SummaryScopeBody>(summaryEndpoint(cohortId), body, {
        params: { enrolled_count: enrolled },
        context: readOnlyRequest(skipErrorToast()),
      })
      .pipe(
        catchError((error: unknown) =>
          POST_FORM_UNSUPPORTED_STATUSES.has(httpStatusOf(error) ?? 0)
            ? this.http.get<EngineGradesSummaryDto>(summaryEndpoint(cohortId), {
                params: {
                  challenge_ids: scope.challengeIds.join(','),
                  ...(mandatory
                    ? { mandatory_challenge_ids: scope.mandatoryChallengeIds.join(',') }
                    : {}),
                  enrolled_count: enrolled,
                },
                context: skipErrorToast(),
              })
            : throwError(() => error),
        ),
      );
  }
}
