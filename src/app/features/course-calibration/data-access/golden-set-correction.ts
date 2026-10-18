import { inject, Injectable } from '@angular/core';
import { catchError, concat, defer, last, map, Observable, of, switchMap, throwError } from 'rxjs';

import {
  GoldenSetDetail,
  GoldenSetVersion,
  planCaseUpdates,
  ScoreCorrection,
} from './calibration.models';
import { CourseGoldenSetsService } from './course-calibration-api';

/**
 * Publishes the next version of a Golden Set with the reference scores a teacher corrected after a
 * run. A published version never changes: the next version is created as a draft, the corrected
 * cases are replaced with their reasons, and the draft is published. The version the run used, and
 * the runs themselves, stay as they were. When a step fails the draft is removed, so no half-done
 * version is left behind.
 */
@Injectable({ providedIn: 'root' })
export class GoldenSetCorrectionService {
  private readonly goldenSets = inject(CourseGoldenSetsService);

  /**
   * @param courseId the course cohort
   * @param baseVersionId the published version the run used
   * @param corrections the teacher's changes, on cases of that version
   * @returns the new published version (its state is the one it had as a draft)
   */
  publishCorrections(
    courseId: string,
    baseVersionId: string,
    corrections: readonly ScoreCorrection[],
  ): Observable<GoldenSetVersion> {
    if (corrections.length === 0) {
      return throwError(() => new Error('There are no corrections to publish'));
    }
    return this.goldenSets.detail(courseId, baseVersionId).pipe(
      switchMap(base =>
        this.goldenSets.nextVersion(courseId, baseVersionId).pipe(
          switchMap(next =>
            this.fill(courseId, next, base, corrections).pipe(
              catchError((failure: unknown) =>
                this.goldenSets.remove(courseId, next.id).pipe(
                  catchError(() => of(undefined)),
                  switchMap(() => throwError(() => failure)),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  /** Replaces the corrected cases of the draft one after the other, then publishes it. */
  private fill(
    courseId: string,
    next: GoldenSetVersion,
    base: GoldenSetDetail,
    corrections: readonly ScoreCorrection[],
  ): Observable<GoldenSetVersion> {
    return this.goldenSets.detail(courseId, next.id).pipe(
      switchMap(draft => {
        const updates = planCaseUpdates(base, draft, corrections).map(update =>
          defer(() => this.goldenSets.updateCase(courseId, next.id, update.case_id, update.input)),
        );
        return concat(...updates).pipe(last(null, null));
      }),
      switchMap(() => this.goldenSets.publish(courseId, next.id)),
      map(() => next),
    );
  }
}
