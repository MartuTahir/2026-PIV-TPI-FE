import { HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, expand, map, reduce } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { I18nPort } from '../../../../core/i18n';

import { MyAttempt, MyAttemptsWirePage } from '../../data-access/my-attempts.models';
import { PRACTICAL_CHALLENGE_API_PATH } from '../../practical-challenges/data-access/practical-challenges.service';
import {
  ChallengeAttemptList,
  ChallengeProgress,
  Correction,
  CourseProgressWirePage,
  MotorAttemptResult,
  ReviewRef,
  SubmissionFiles,
  SubmissionMetadata,
} from './attempt-feedback.models';
import { attemptsOfChallenge, toNumber } from './attempt-feedback.rules';

/** Motor's largest page for both listings. */
const PAGE_SIZE = 48;
/** Upper bound of pages read while looking for one challenge, so the loop always ends. */
const MAX_PAGES = 20;

const encode = (value: string): string => encodeURIComponent(value);

/**
 * Data source of the practical review screen. The page talks only to this service, so the day
 * Motor publishes a composed review endpoint the sources below change here and nowhere else.
 *
 * v1 sources (no new Motor endpoint):
 * - Motor: the student's own attempt list, the attempt result and the course progress.
 * - Practical, through the gateway: the correction, the submission metadata and its files.
 *
 * Known limitations of v1:
 * - The correction read is the latest one (`/correction`). If the attempt was corrected again,
 *   it may not be the one behind the grade Motor shows, until Motor stores the `correction_id`
 *   it received. The screen shows `evaluatedAt` next to the feedback so the student can tell.
 * - Motor exposes no field that says which attempt is the one that counts, so this service does
 *   not compute it; it only passes along the counted score of the challenge when Motor sends it.
 *
 * Practical travels snake_case, so every request goes through the shared case converter.
 */
@Injectable({ providedIn: 'root' })
export class AttemptFeedbackService {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);

  /** Academic result of the attempt (Motor). 404/403 mean it is not available to this student. */
  result(ref: () => ReviewRef | undefined): HttpResourceRef<MotorAttemptResult | undefined> {
    return this.http.resource<MotorAttemptResult>(() => {
      const value = ref();
      return value
        ? `/engine-challenge/challenges/${encode(value.challengeId)}/intentos/${encode(value.attemptId)}`
        : undefined;
    });
  }

  /**
   * Latest correction of the attempt (Practical). Sends the UI language as `Accept-Language`
   * on this request only, and reads the language signal inside the request so a language
   * change reads the same stored correction again in the new language.
   */
  correction(attemptId: () => string | undefined): HttpResourceRef<Correction | undefined> {
    return this.http.resource<Correction>(() => {
      const id = attemptId();
      return id
        ? {
            url: `${PRACTICAL_CHALLENGE_API_PATH}/attempts/${encode(id)}/correction`,
            headers: { 'Accept-Language': this.i18n.locale() },
          }
        : undefined;
    });
  }

  /** Metadata of the frozen submission (Practical). Independent of the correction and of Git. */
  submission(attemptId: () => string | undefined): HttpResourceRef<SubmissionMetadata | undefined> {
    return this.http.resource<SubmissionMetadata>(() => {
      const id = attemptId();
      return id ? `${PRACTICAL_CHALLENGE_API_PATH}/attempts/${encode(id)}/submission` : undefined;
    });
  }

  /** Files of the frozen submission (Practical). Read-only text; loaded only on demand. */
  files(attemptId: () => string | undefined): HttpResourceRef<SubmissionFiles | undefined> {
    return this.http.resource<SubmissionFiles>(() => {
      const id = attemptId();
      return id
        ? `${PRACTICAL_CHALLENGE_API_PATH}/attempts/${encode(id)}/submission/files`
        : undefined;
    });
  }

  /**
   * The student's practical attempts of one challenge, read from the own-attempt list and
   * filtered by challenge and course. `null` when the list has none for that pair.
   */
  challengeAttempts(
    target: () => { challengeId: string; courseId: string } | undefined,
  ): ResourceRef<ChallengeAttemptList | null | undefined> {
    return rxResource({
      params: target,
      stream: ({ params }) =>
        this.allOwnAttempts().pipe(
          map(attempts => attemptsOfChallenge(attempts, params.challengeId, params.courseId)),
        ),
    });
  }

  /**
   * Attempts left and counted score of the challenge, from Motor's course progress. `null`
   * when the progress does not list the challenge.
   */
  progress(
    target: () => { courseId: string; challengeId: string } | undefined,
  ): ResourceRef<ChallengeProgress | null | undefined> {
    return rxResource({
      params: target,
      stream: ({ params }) =>
        this.courseProgress(params.courseId).pipe(
          map(rows => {
            const row = rows.find(item => item.challengeId === params.challengeId);
            return row
              ? {
                  attemptsUsed: toNumber(row.attemptsUsed),
                  attemptsLeft: toNumber(row.attemptsLeft),
                  countedScore: toNumber(row.countedScore),
                }
              : null;
          }),
        ),
    });
  }

  private allOwnAttempts(): Observable<MyAttempt[]> {
    const page = (index: number): Observable<MyAttemptsWirePage> =>
      this.http.get<MyAttemptsWirePage>(
        `/engine-challenge/attempts/me?page=${index}&size=${PAGE_SIZE}&type=PRACTICAL`,
      );
    return page(0).pipe(
      expand(current =>
        current.page + 1 < current.totalPages && current.page + 1 < MAX_PAGES
          ? page(current.page + 1)
          : EMPTY,
      ),
      reduce((all: MyAttempt[], current) => [...all, ...current.content], []),
    );
  }

  private courseProgress(courseId: string): Observable<CourseProgressWirePage['content']> {
    const page = (index: number): Observable<CourseProgressWirePage> =>
      this.http.get<CourseProgressWirePage>(
        `/engine-challenge/courses/${encode(courseId)}/progress?page=${index}&size=${PAGE_SIZE}`,
      );
    return page(0).pipe(
      expand(current =>
        current.page + 1 < current.totalPages && current.page + 1 < MAX_PAGES
          ? page(current.page + 1)
          : EMPTY,
      ),
      reduce((all: CourseProgressWirePage['content'], current) => [...all, ...current.content], []),
    );
  }
}
