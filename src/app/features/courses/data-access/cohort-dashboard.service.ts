import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { CohortSummary } from './cohort-dashboard.models';

/**
 * Path of the counters of one cohort in Courses, relative to `environment.apiUrl`.
 *
 * @param cohortId cohort whose counters are read; it is the id of the URL, not `courseBaseId`.
 * @returns the path of the summary.
 */
export const cohortSummaryEndpoint = (cohortId: string): string =>
  `/course/course-cohorts/${encodeURIComponent(cohortId)}/summary`;

/**
 * Reads the counters of a cohort for its summary tab. Every block of the tab owns its request, so
 * one failure leaves the others usable, and each block explains its own failure: that is why the
 * request skips the global error toast (the same criterion as `StudentProgressService`).
 *
 * Queries are `httpResource`s that send nothing while the cohort id is `undefined`. They must be
 * created in an injection context.
 */
@Injectable({ providedIn: 'root' })
export class CohortDashboardService {
  private readonly http = inject(HttpGenericService);

  /**
   * Enrollments, invitations, groups, team and attendance totals of one cohort (Courses). Courses
   * answers ADMIN, GESTOR and the PROFESSOR with a write assignment; anyone else gets a 403.
   *
   * @param cohortId id of the cohort, or `undefined` while it is not ready to be read.
   */
  summaryResource(cohortId: () => string | undefined): HttpResourceRef<CohortSummary | undefined> {
    return this.http.resource<CohortSummary>(() => {
      const id = cohortId();
      return id
        ? {
            url: cohortSummaryEndpoint(id),
            context: new HttpContext().set(SKIP_ERROR_TOAST, true),
          }
        : undefined;
    });
  }
}
