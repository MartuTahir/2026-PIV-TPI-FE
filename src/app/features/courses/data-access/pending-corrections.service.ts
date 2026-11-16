import { Injectable, inject } from '@angular/core';

import { Observable, map, of } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { skipErrorToast } from '../../../core/interceptors/auth.interceptor';
import { fetchAllCourseAttempts } from '../../challenges/data-access/course-attempts-pages';
import { CourseAttemptItem } from '../../challenges/data-access/submission-tracking.models';

/** Attempt statuses that wait for a professor: delivered and not yet graded. */
const AWAITING_CORRECTION = ['SUBMITTED', 'EVALUATING', 'PENDING_MANUAL'] as const;

/** Motor's queue of a cohort: every attempt of every challenge, filtered by status on the server. */
const courseQueueEndpoint = (cohortId: string): string =>
  `/engine-challenge/courses/${encodeURIComponent(cohortId)}/attempts`;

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
}

/** Router commands of the screen where this attempt is corrected. */
export function pendingReviewCommands(item: PendingCorrection): string[] {
  return item.contentType === 'THEORETICAL'
    ? ['/challenges/theoretical/teacher/attempts', item.attemptId]
    : ['/challenges/practical/attempts', item.attemptId, 'review'];
}

/**
 * Every attempt of the course that waits for a correction, across challenges, from Motor's cohort
 * queue: one list filtered by status on the server and read page by page, instead of one request per
 * challenge. Only the challenges of the scope (the course's columns) and its students are kept.
 * The read is quiet: the page and the bar tell a failure themselves.
 */
@Injectable({ providedIn: 'root' })
export class PendingCorrectionsService {
  private readonly http = inject(HttpGenericService);

  load(scope: PendingScope): Observable<PendingCorrectionsResult> {
    if (!scope.challenges.length) {
      return of({ items: [] });
    }
    const challenges = new Map(scope.challenges.map(ref => [ref.challengeId, ref]));
    return fetchAllCourseAttempts<CourseAttemptItem>(
      this.http,
      courseQueueEndpoint(scope.cohortId),
      { status: AWAITING_CORRECTION.join(',') },
      skipErrorToast(),
    ).pipe(
      map(attempts => ({
        items: this.pendingOf(scope, challenges, attempts).sort(
          (a, b) =>
            (a.submittedAt ?? '9999').localeCompare(b.submittedAt ?? '9999') ||
            a.attemptId.localeCompare(b.attemptId),
        ),
      })),
    );
  }

  private pendingOf(
    scope: PendingScope,
    challenges: ReadonlyMap<string, PendingChallengeRef>,
    attempts: readonly CourseAttemptItem[],
  ): PendingCorrection[] {
    const awaiting = new Set<string>(AWAITING_CORRECTION);
    return attempts.flatMap(attempt => {
      const challenge = attempt.challengeId ? challenges.get(attempt.challengeId) : undefined;
      if (!challenge || !awaiting.has(attempt.status) || !scope.students.has(attempt.studentId)) {
        return [];
      }
      return [
        {
          attemptId: attempt.attemptId,
          challengeId: challenge.challengeId,
          challengeTitle: challenge.title,
          contentType: challenge.contentType,
          studentId: attempt.studentId,
          studentName: scope.students.get(attempt.studentId) ?? '',
          attemptNumber: attempt.attemptNumber ?? null,
          submittedAt: attempt.submittedAt ?? null,
        },
      ];
    });
  }
}
