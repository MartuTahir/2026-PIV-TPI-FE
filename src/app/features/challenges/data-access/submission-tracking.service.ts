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
import { paginateAll } from './paginate-all';
import { ChallengeCatalog, ChallengeVersion } from '../types/challenge-response';
import {
  TrackingAttempt,
  TrackingChallenge,
  TrackingContext,
  TrackingSnapshot,
  isVariantAttempt,
  trackingStudentIds,
} from './submission-tracking.models';

/** Item of Motor's professor view of a challenge in a course: it names the student of each attempt. */
type CourseAttemptItem = Pick<TrackingAttempt, 'attemptId' | 'studentId' | 'status'> &
  Partial<
    Pick<
      TrackingAttempt,
      | 'attemptNumber'
      | 'startedAt'
      | 'submittedAt'
      | 'completedAt'
      | 'score'
      | 'effectiveScore'
      | 'verdict'
      | 'closureReason'
      | 'late'
      | 'variantId'
    >
  >;

/** Composes existing APIs; no synthetic students or implicit cohort. Partial loads are flagged. */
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

  /**
   * The page explains a load failure in its own callout, so the challenge, cohort and attempts
   * reads stay out of the global toast.
   */
  load(context: TrackingContext): Observable<TrackingSnapshot> {
    const challengePath = this.challenges + '/' + encodeURIComponent(context.challengeId);
    const cohortPath = '/course/course-cohorts/' + encodeURIComponent(context.cohortId);
    return forkJoin({
      challenge: this.challengeHeader(challengePath),
      cohort: this.http.get<CourseCohortDetail>(cohortPath, { context: skipErrorToast() }),
      // Names are a nicety: a failing roster degrades to "name unavailable" instead of no screen.
      roster: paginateAll<RosterStudent>(
        this.http,
        COHORT_ROSTER_ENDPOINT.replace('{cohortId}', encodeURIComponent(context.cohortId)),
      ).pipe(catchError(() => of(null))),
      students: paginateAll<EnrollmentResponse>(this.http, cohortPath + '/enrollments').pipe(
        switchMap(enrollments =>
          this.attempts(context, trackingStudentIds(enrollments, context.cohortId)).pipe(
            switchMap(attempts =>
              this.variantPool(context, attempts).pipe(
                map(variantPool => ({ enrollments, attempts, variantPool })),
              ),
            ),
          ),
        ),
      ),
    }).pipe(
      map(({ challenge, cohort, roster, students }) => ({
        context,
        challenge,
        cohort,
        roster: roster ?? [],
        rosterUnavailable: roster === null,
        ...students,
      })),
    );
  }

  /**
   * Header data of the tracked challenge. The identity lookup never carries the
   * title, so it is read from the owned version history; a professor who is not
   * the author cannot read that history, the header degrades to no title and the
   * refusal stays out of the global toast, since this screen already absorbs it.
   */
  private challengeHeader(challengePath: string): Observable<TrackingChallenge> {
    return forkJoin({
      catalog: this.http.get<ChallengeCatalog>(challengePath, { context: skipErrorToast() }),
      versions: this.http
        .get<ChallengeVersion[]>(challengePath + '/versiones', {
          context: new HttpContext().set(SKIP_ERROR_TOAST, true),
        })
        .pipe(catchError(() => of(null))),
    }).pipe(
      map(({ catalog, versions }) => ({
        id: catalog.id,
        title: versions?.[0]?.title ?? null,
        currentVersion: catalog.currentVersion,
        type: catalog.type,
      })),
    );
  }

  /**
   * Every attempt of the challenge in the cohort in one request, instead of one per student:
   * Motor filters by cohort and challenge on the server and names the student of each attempt.
   * Only students that may own attempts in the cohort are kept, as with the per-student reads.
   */
  private attempts(context: TrackingContext, studentIds: string[]): Observable<TrackingAttempt[]> {
    const endpoint =
      '/engine-challenge/courses/' +
      encodeURIComponent(context.cohortId) +
      '/challenges/' +
      encodeURIComponent(context.challengeId) +
      '/attempts';
    const students = new Set(studentIds);
    if (!students.size) {
      return of([]);
    }
    return this.http.get<CourseAttemptItem[]>(endpoint, { context: skipErrorToast() }).pipe(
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
