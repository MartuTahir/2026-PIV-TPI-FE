import { inject, Injectable, ResourceRef } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import {
  EMPTY,
  Observable,
  expand,
  forkJoin,
  from,
  map,
  mergeMap,
  of,
  reduce,
  switchMap,
  toArray,
} from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { CourseCohortDetail } from '../../courses/data-access/cohort-detail.models';
import { EnrollmentResponse } from '../../courses/data-access/enrollment.models';
import { COHORT_ROSTER_ENDPOINT, RosterStudent } from '../../courses/data-access/roster.models';
import { Challenge } from '../types/challenge-response';
import { TrackingAttempt, TrackingContext, TrackingSnapshot } from './submission-tracking.models';

interface CoursePage<T> {
  content: T[];
  page: number;
  totalPages: number;
}

/** Composes existing APIs; no synthetic students, implicit cohort or partial-success totals. */
@Injectable({ providedIn: 'root' })
export class SubmissionTrackingService {
  private readonly http = inject(HttpGenericService);
  private readonly challenges = '/engine-challenge/challenges';

  resource(context: () => TrackingContext | undefined): ResourceRef<TrackingSnapshot | undefined> {
    return rxResource({
      // A defined request also aborts the previous stream when the route loses its cohort.
      params: () => ({ context: context() }),
      stream: ({ params }) => (params.context ? this.load(params.context) : of(undefined)),
    });
  }

  load(context: TrackingContext): Observable<TrackingSnapshot> {
    const challengePath = this.challenges + '/' + encodeURIComponent(context.challengeId);
    const cohortPath = '/course/course-cohorts/' + encodeURIComponent(context.cohortId);
    return forkJoin({
      challenge: this.http.get<Challenge>(challengePath),
      cohort: this.http.get<CourseCohortDetail>(cohortPath),
      enrollments: this.allPages<EnrollmentResponse>(cohortPath + '/enrollments'),
      roster: this.allPages<RosterStudent>(
        COHORT_ROSTER_ENDPOINT.replace('{cohortId}', encodeURIComponent(context.cohortId)),
      ),
      attempts: this.http.get<{ attemptId: string }[]>(challengePath + '/intentos').pipe(
        switchMap(items =>
          from([...new Set(items.map(item => item.attemptId))]).pipe(
            // Bounded concurrency; switching context cancels all pending HTTP requests.
            mergeMap(
              id =>
                this.http.get<TrackingAttempt>(
                  challengePath + '/intentos/' + encodeURIComponent(id),
                ),
              4,
            ),
            toArray(),
            map(attempts =>
              attempts
                .filter(
                  attempt =>
                    attempt.challengeId === context.challengeId &&
                    attempt.courseId === context.cohortId,
                )
                .sort(
                  (a, b) =>
                    (b.startedAt ?? '').localeCompare(a.startedAt ?? '') ||
                    a.attemptId.localeCompare(b.attemptId),
                ),
            ),
          ),
        ),
      ),
    }).pipe(map(data => ({ ...data, context })));
  }

  annul(context: TrackingContext, attemptId: string, reason: string): Observable<unknown> {
    return this.http.post(
      this.challenges +
        '/' +
        encodeURIComponent(context.challengeId) +
        '/intentos/' +
        encodeURIComponent(attemptId) +
        '/anulacion',
      { reason: reason.trim() },
    );
  }

  private allPages<T>(endpoint: string): Observable<T[]> {
    const page = (index: number): Observable<CoursePage<T>> =>
      this.http.get<CoursePage<T>>(endpoint, { params: { page: index, size: 100 } }).pipe(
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
      reduce((items, result) => items.concat(result.content), [] as T[]),
    );
  }
}
