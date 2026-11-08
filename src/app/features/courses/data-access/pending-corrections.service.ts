import { Injectable, inject } from '@angular/core';

import { Observable, catchError, from, map, mergeMap, of, toArray } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { skipErrorToast } from '../../../core/interceptors/auth.interceptor';
import {
  CourseAttemptItem,
  courseAttemptsEndpoint,
} from '../../challenges/data-access/submission-tracking.models';

/** Attempt statuses that wait for a professor: delivered and not yet graded. */
const AWAITING_CORRECTION = new Set(['SUBMITTED', 'EVALUATING', 'PENDING_MANUAL']);

/** Requests in flight at once: a course with many pending challenges must not open them all together. */
const MAX_CONCURRENT_READS = 4;

/** A challenge of the course whose attempts may be waiting. */
export interface PendingChallengeRef {
  challengeId: string;
  title: string;
  contentType: string | null;
}

/** What is read to build the queue: the course, its challenges and the students that count. */
export interface PendingScope {
  cohortId: string;
  challenges: readonly PendingChallengeRef[];
  /** Student id to the name shown; only these students are listed, like the grades tab. */
  students: ReadonlyMap<string, string>;
}

/** One delivered attempt waiting for its correction. */
export interface PendingCorrection {
  attemptId: string;
  challengeId: string;
  challengeTitle: string;
  contentType: string | null;
  studentId: string;
  studentName: string;
  attemptNumber: number | null;
  submittedAt: string | null;
}

export interface PendingCorrectionsResult {
  /** Oldest delivery first: the one that has waited longest is corrected first. */
  items: PendingCorrection[];
  /** Challenges whose attempts could not be read; the list is incomplete when above zero. */
  failedChallenges: number;
}

/** Router commands of the screen where this attempt is corrected. */
export function pendingReviewCommands(item: PendingCorrection): string[] {
  return item.contentType === 'THEORETICAL'
    ? ['/challenges/theoretical/teacher/attempts', item.attemptId]
    : ['/challenges/practical/attempts', item.attemptId, 'review'];
}

/**
 * Every attempt of the course that waits for a correction, across challenges. The grades matrix only
 * counts them per student and challenge, so the attempts themselves are read from the same Motor list
 * the submission tracking uses, one request per challenge of the scope, a few at a time. The caller
 * narrows the scope to the challenges that have something pending; this service reads every challenge
 * it is given.
 */
@Injectable({ providedIn: 'root' })
export class PendingCorrectionsService {
  private readonly http = inject(HttpGenericService);

  load(scope: PendingScope): Observable<PendingCorrectionsResult> {
    if (!scope.challenges.length) {
      return of({ items: [], failedChallenges: 0 });
    }
    return from(scope.challenges).pipe(
      mergeMap(
        challenge =>
          this.http
            .get<CourseAttemptItem[]>(
              courseAttemptsEndpoint(scope.cohortId, challenge.challengeId),
              { context: skipErrorToast() },
            )
            .pipe(
              map(attempts => ({ ok: true, items: this.pendingOf(scope, challenge, attempts) })),
              // The page tells the user the list is incomplete; no global toast repeats it.
              catchError(() => of({ ok: false, items: [] as PendingCorrection[] })),
            ),
        MAX_CONCURRENT_READS,
      ),
      toArray(),
      map(results => ({
        items: results
          .flatMap(result => result.items)
          .sort(
            (a, b) =>
              (a.submittedAt ?? '9999').localeCompare(b.submittedAt ?? '9999') ||
              a.attemptId.localeCompare(b.attemptId),
          ),
        failedChallenges: results.filter(result => !result.ok).length,
      })),
    );
  }

  private pendingOf(
    scope: PendingScope,
    challenge: PendingChallengeRef,
    attempts: readonly CourseAttemptItem[],
  ): PendingCorrection[] {
    return attempts
      .filter(
        attempt => AWAITING_CORRECTION.has(attempt.status) && scope.students.has(attempt.studentId),
      )
      .map(attempt => ({
        attemptId: attempt.attemptId,
        challengeId: challenge.challengeId,
        challengeTitle: challenge.title,
        contentType: challenge.contentType,
        studentId: attempt.studentId,
        studentName: scope.students.get(attempt.studentId) ?? '',
        attemptNumber: attempt.attemptNumber ?? null,
        submittedAt: attempt.submittedAt ?? null,
      }));
  }
}
