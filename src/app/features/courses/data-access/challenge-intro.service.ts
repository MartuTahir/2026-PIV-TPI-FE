import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';

/** Kind of challenge, as the Motor names it. */
export type ChallengeIntroType = 'THEORETICAL' | 'PRACTICAL';

/**
 * `GET /engine-challenge/courses/{courseId}/challenges/{challengeId}/intro`: what a student reads
 * before opening an attempt (row 83 of the pending tasks). Fields arrive in camelCase through the
 * case-converter interceptor.
 */
export interface ChallengeIntro {
  challengeId: string;
  title: string;
  /** The author's HTML statement; it is sanitized again when shown. */
  description: string | null;
  type: ChallengeIntroType;
  difficulty: string;
  /** Attempts allowed, null when unlimited. */
  retries: number | null;
  timeLimitMinutes: number | null;
  dueDate: string | null;
  approvalThreshold: number | null;
  thresholdInclusive: boolean | null;
  xp: number | null;
  coins: number | null;
  itemsAllowed: boolean | null;
  llmAllowed: boolean | null;
}

/** Path of a challenge introduction, shared by the live read and the one-off read. */
function challengeIntroUrl(courseId: string, challengeId: string): string {
  return `/engine-challenge/courses/${encodeURIComponent(courseId)}/challenges/${encodeURIComponent(challengeId)}/intro`;
}

/** Reads the introduction of a challenge for the student about to open it. */
@Injectable({ providedIn: 'root' })
export class ChallengeIntroService {
  private readonly http = inject(HttpGenericService);

  /**
   * Live read of a challenge introduction; idle while either id is missing.
   * Its failures are shown by the page itself, so they never raise the global toast.
   */
  intro(
    courseId: () => string | undefined,
    challengeId: () => string | undefined,
  ): HttpResourceRef<ChallengeIntro | undefined> {
    return this.http.resource<ChallengeIntro>(() => {
      const course = courseId();
      const challenge = challengeId();
      return course && challenge
        ? {
            url: challengeIntroUrl(course, challenge),
            context: new HttpContext().set(SKIP_ERROR_TOAST, true),
          }
        : undefined;
    });
  }

  /**
   * One-off read of a challenge introduction, for a check that runs once (the entry question).
   * Its failures are handled by the caller, so they never raise the global toast.
   * @param courseId course-cohort of the challenge
   * @param challengeId challenge to read
   */
  read(courseId: string, challengeId: string): Observable<ChallengeIntro> {
    return this.http.get<ChallengeIntro>(challengeIntroUrl(courseId, challengeId), {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }
}
