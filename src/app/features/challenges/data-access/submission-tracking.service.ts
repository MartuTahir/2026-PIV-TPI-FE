import { HttpContext } from '@angular/common/http';
import { inject, Injectable, ResourceRef } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST, skipErrorToast } from '../../../core/interceptors/auth.interceptor';
import { CourseCohortDetail } from '../../courses/data-access/cohort-detail.models';
import { EnrollmentResponse } from '../../courses/data-access/enrollment.models';
import { COHORT_ROSTER_ENDPOINT, RosterStudent } from '../../courses/data-access/roster.models';
import { ChallengeVariant } from '../practical-challenges/data-access/challenge-variants.models';
import { variantsEndpoint } from '../practical-challenges/data-access/challenge-variants.service';
import { EvidenceStudentService } from '../practical-challenges/evidence/data-access/evidence-student.service';
import { paginateAll } from './paginate-all';
import { ChallengesService } from './challenges.service';
import { fetchAllCourseAttempts } from './course-attempts-pages';
import {
  TrackingAttempt,
  TrackingChallenge,
  TrackingContext,
  CourseAttemptItem,
  TrackingSnapshot,
  courseAttemptsEndpoint,
  isVariantAttempt,
  trackingStudentIds,
} from './submission-tracking.models';

/** Composes existing APIs; no synthetic students or implicit cohort. Partial loads are flagged. */
@Injectable({ providedIn: 'root' })
export class SubmissionTrackingService {
  private readonly http = inject(HttpGenericService);
  private readonly students = inject(EvidenceStudentService);
  private readonly challengeLookup = inject(ChallengesService);
  private readonly challenges = '/engine-challenge/challenges';

  resource(context: () => TrackingContext | undefined): ResourceRef<TrackingSnapshot | undefined> {
    return rxResource({
      // A defined request also aborts the previous stream when the route loses its cohort.
      params: () => ({ context: context() }),
      stream: ({ params }) => (params.context ? this.load(params.context) : of(undefined)),
    });
  }

  /**
   * The page explains a load failure in its own callout, so the challenge, cohort and attempts
   * reads stay out of the global toast.
   */
  load(context: TrackingContext): Observable<TrackingSnapshot> {
    const cohortPath = '/course/course-cohorts/' + encodeURIComponent(context.cohortId);
    return forkJoin({
      challenge: this.challengeHeader(context.challengeId),
      cohort: this.http.get<CourseCohortDetail>(cohortPath, { context: skipErrorToast() }),
      // Names are a nicety: a failing roster degrades to "name unavailable" instead of no screen.
      roster: paginateAll<RosterStudent>(
        this.http,
        COHORT_ROSTER_ENDPOINT.replace('{cohortId}', encodeURIComponent(context.cohortId)),
      ).pipe(catchError(() => of(null))),
      // Enrollments rarely carry a legajo, so the roster cannot name most students: the participants
      // list names them by user id. Like the roster, a failure only degrades the names.
      names: this.students
        .roster(context.cohortId)
        .pipe(catchError(() => of(new Map<string, string>()))),
      students: paginateAll<EnrollmentResponse>(this.http, cohortPath + '/enrollments').pipe(
        switchMap(enrollments =>
          this.attemptsWithPool(context, enrollments).pipe(map(read => ({ enrollments, ...read }))),
        ),
      ),
    }).pipe(
      map(({ challenge, cohort, roster, names, students }) => ({
        context,
        challenge,
        cohort,
        roster: roster ?? [],
        rosterUnavailable: roster === null,
        names,
        ...students,
      })),
    );
  }

  /**
   * Reads only the attempts of a loaded tracking again, for a background refresh: a new delivery
   * or a correction changes the attempts, not the challenge, the cohort or its students. Quiet like
   * {@link load}; the caller keeps what is on screen when it fails.
   *
   * @param snapshot the tracking on screen
   * @returns the same tracking with its attempts and variant pool read again
   */
  refreshAttempts(snapshot: TrackingSnapshot): Observable<TrackingSnapshot> {
    return this.attemptsWithPool(snapshot.context, snapshot.enrollments).pipe(
      map(read => ({ ...snapshot, ...read })),
    );
  }

  /** The attempts of the cohort's students and, when some ran on a variant, the variant pool. */
  private attemptsWithPool(
    context: TrackingContext,
    enrollments: EnrollmentResponse[],
  ): Observable<Pick<TrackingSnapshot, 'attempts' | 'variantPool'>> {
    return this.attempts(context, trackingStudentIds(enrollments, context.cohortId)).pipe(
      switchMap(attempts =>
        this.variantPool(context, attempts).pipe(map(variantPool => ({ attempts, variantPool }))),
      ),
    );
  }

  /**
   * Header data of the tracked challenge, from Motor's summary: one request that names the
   * challenge for any professor of the organization, author or not.
   */
  private challengeHeader(challengeId: string): Observable<TrackingChallenge> {
    return this.challengeLookup
      .getChallengeSummary(challengeId, { context: skipErrorToast() })
      .pipe(
        map(summary => ({
          id: summary.challengeId,
          title: summary.title?.trim() || null,
          currentVersion: summary.currentVersion ?? null,
          type: summary.type,
        })),
      );
  }

  /**
   * Every attempt of the challenge in the cohort, instead of one read per student: Motor filters
   * by cohort and challenge on the server and names the student of each attempt. Every page is
   * read. Only students that may own attempts in the cohort are kept.
   */
  private attempts(context: TrackingContext, studentIds: string[]): Observable<TrackingAttempt[]> {
    const endpoint = courseAttemptsEndpoint(context.cohortId, context.challengeId);
    const students = new Set(studentIds);
    if (!students.size) {
      return of([]);
    }
    return fetchAllCourseAttempts<CourseAttemptItem>(
      this.http,
      endpoint,
      {},
      skipErrorToast(),
    ).pipe(
      map(items =>
        items
          .filter(item => students.has(item.studentId))
          .map(item => ({
            attemptId: item.attemptId,
            challengeId: context.challengeId,
            courseId: context.cohortId,
            studentId: item.studentId,
            attemptNumber: item.attemptNumber ?? null,
            status: item.status,
            startedAt: item.startedAt ?? null,
            submittedAt: item.submittedAt ?? null,
            completedAt: item.completedAt ?? null,
            score: item.score ?? null,
            effectiveScore: item.effectiveScore ?? null,
            verdict: item.verdict ?? null,
            closureReason: item.closureReason ?? null,
            late: item.late ?? false,
            variantId: item.variantId,
          }))
          .sort(
            (a, b) =>
              (b.startedAt ?? '').localeCompare(a.startedAt ?? '') ||
              a.attemptId.localeCompare(b.attemptId),
          ),
      ),
    );
  }

  /**
   * Pool rows of the tracked base, read only when an attempt ran on one of its variants, so the
   * table can number it. A refused or failed read is null: the variant is then named by its id.
   */
  private variantPool(
    context: TrackingContext,
    attempts: TrackingAttempt[],
  ): Observable<ChallengeVariant[] | null> {
    if (!attempts.some(attempt => isVariantAttempt(attempt))) {
      return of(null);
    }
    return this.http
      .get<ChallengeVariant[]>(variantsEndpoint(context.challengeId), {
        context: skipErrorToast(),
      })
      .pipe(catchError(() => of(null)));
  }

  /** The tracking page explains every failure next to the reason, so no global toast repeats it. */
  annul(context: TrackingContext, attemptId: string, reason: string): Observable<unknown> {
    return this.http.post(
      this.challenges +
        '/' +
        encodeURIComponent(context.challengeId) +
        '/intentos/' +
        encodeURIComponent(attemptId) +
        '/anulacion',
      { reason: reason.trim() },
      { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
    );
  }

  /** Records a professor's manual grade for a submitted or pending-manual attempt. */
  grade(context: TrackingContext, attemptId: string, score: number): Observable<void> {
    return this.http.post<void>(
      this.challenges +
        '/' +
        encodeURIComponent(context.challengeId) +
        '/intentos/' +
        encodeURIComponent(attemptId) +
        '/calificacion',
      { score },
    );
  }
}
