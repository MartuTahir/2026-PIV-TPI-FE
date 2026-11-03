import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Observable, catchError, forkJoin, map, of, timeout } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../core/http';
import { ApiResponse } from '../../../core/models/api-response.model';
import { teacherPanelEndpoint } from '../../admin/slices/16-teacher-panel/data-access/teacher-panel.models';
import type { TeacherPanel } from '../../admin/slices/16-teacher-panel/data-access/teacher-panel.models';
import { APPEALS_PATH } from '../../challenges/theoretical-challenges/data-access/appeal-queue.service';
import type { PendingAppeal } from '../../challenges/theoretical-challenges/data-access/appeal.models';
import { PENDING_BY_CONTENT_PATH } from '../../challenges/theoretical-challenges/data-access/manual-correction.service';
import type { PendingByContent } from '../../challenges/theoretical-challenges/data-access/manual-correction.models';
import type { CohortSummary } from '../../courses/data-access/cohort-dashboard.models';
import {
  cohortProgressEndpoint,
  cohortSummaryEndpoint,
} from '../../courses/data-access/cohort-dashboard.service';
import type { RoadmapCohortProgressWire } from '../../courses/data-access/cohort-progress.models';
import type { CourseCohortItem } from '../../courses/data-access/course-cohort.models';
import { ProfessorCourseOverview } from './professor-overview.models';

/** A read slower than this shows as "no data": it cannot hold the to-do list back. */
const READ_TIMEOUT_MS = 4000;

/**
 * Reads what the professor home shows of each course.
 *
 * There is no endpoint for every course together, so each course costs five reads.
 * ponytail: one fan-out per course, replace it with a backend summary when there is one.
 */
@Injectable({ providedIn: 'root' })
export class ProfessorOverviewService {
  private readonly http = inject(HttpGenericService);

  /** Overview of the given courses. A read that fails leaves only its own values as `null`. */
  overview(
    cohorts: () => readonly CourseCohortItem[],
  ): ResourceRef<ProfessorCourseOverview[] | undefined> {
    return rxResource({
      params: () => {
        const list = cohorts();
        return list.length > 0 ? { list } : undefined;
      },
      stream: ({ params }) => forkJoin(params.list.map(cohort => this.course(cohort))),
    });
  }

  private course(cohort: CourseCohortItem): Observable<ProfessorCourseOverview> {
    const id = cohort.id;
    const params = { cohortId: id };
    return forkJoin({
      summary: this.read<CohortSummary>(cohortSummaryEndpoint(id)),
      progress: this.read<ApiResponse<RoadmapCohortProgressWire>>(cohortProgressEndpoint(id)),
      panel: this.read<TeacherPanel>(teacherPanelEndpoint(id)),
      answers: this.read<PendingByContent[]>(PENDING_BY_CONTENT_PATH, params),
      appeals: this.read<PendingAppeal[]>(APPEALS_PATH, params),
    }).pipe(
      map(({ summary, progress, panel, answers, appeals }) => {
        const wire = progress?.data ?? null;
        const dues = (answers ?? [])
          .map(item => item.nextTeacherDueAt ?? item.nextDueAt)
          .filter((due): due is string => !!due)
          .sort();
        return {
          id,
          name: cohort.courseBaseName,
          approvalRate: panel?.courseApprovalRate ?? null,
          progress: wire?.nodes?.completedPctAverage ?? null,
          active: wire?.activeLast7Days ?? wire?.activeLast_7Days ?? null,
          enrolled: wire?.totalEnrolled ?? null,
          attendance: summary?.attendance.averagePercent ?? null,
          highRisk: panel ? (panel.riskDistribution.RED ?? 0) : null,
          pendingAnswers: answers ? answers.reduce((sum, item) => sum + item.pending, 0) : null,
          nextDueAt: dues[0] ?? null,
          appeals: appeals?.length ?? null,
          requests: summary ? (summary.enrollments.byStatus.PENDING ?? 0) : null,
        };
      }),
    );
  }

  /** Quiet read: the home shows "Sin datos" in the value that failed, never a toast. */
  private read<T>(url: string, params?: Record<string, string>): Observable<T | null> {
    return this.http.get<T>(url, { ...(params ? { params } : {}), context: skipErrorToast() }).pipe(
      timeout(READ_TIMEOUT_MS),
      catchError(() => of(null)),
    );
  }
}
