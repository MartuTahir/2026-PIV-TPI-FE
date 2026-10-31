import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map, of } from 'rxjs';

import { CohortGradesService } from './cohort-grades.service';
import { gradebookRows } from './cohort-grades.view';
import { CourseGradesSummaryView, GradesSummaryGradebook } from './cohort-grades-summary.models';
import { summarizeGradebook } from './cohort-grades-summary.view';

/** What the grades section of the summary needs: the summary and the grades per student. */
export interface CohortGradesSummaryData {
  /** In the shape E1 will answer, so the source can change without touching the components. */
  summary: CourseGradesSummaryView;
  /** Per student, which E1 does not answer: it always comes from the gradebook. */
  gradebook: GradesSummaryGradebook;
}

/**
 * Reads the grades summary of a cohort. Today it adds up the gradebook (roster + Motor's matrix)
 * in the browser; when Motor answers `grades/summary` (E1) only this class changes, and the
 * components and the page keep reading the same model. Permissions are checked by the endpoints
 * behind the gradebook (`engine-challenge.grade-roster.read` and the roadmap and roster reads).
 *
 * The query is an `rxResource` that reads nothing while the cohort id is `undefined`. It must be
 * created in an injection context.
 */
@Injectable({ providedIn: 'root' })
export class CohortGradesSummaryService {
  private readonly grades = inject(CohortGradesService);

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
          ? this.grades.loadGradebook({ cohortId: id }).pipe(
              map(snapshot => ({
                summary: summarizeGradebook(id, snapshot),
                gradebook: {
                  columns: snapshot.columns,
                  rows: gradebookRows(snapshot.students, snapshot.columns, snapshot.matrix),
                },
              })),
            )
          : of(undefined),
    });
  }
}
