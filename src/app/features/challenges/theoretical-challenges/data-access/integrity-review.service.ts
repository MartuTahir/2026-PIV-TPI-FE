import type { HttpResourceRef } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';

import { HttpGenericService, skipErrorToast, valueOr } from '../../../../core/http';
import { ChallengeResponse } from '../../types/challenge-response';

import { IntegrityReviewDetail, IntegrityReviewList } from './integrity-review.models';

export const INTEGRITY_REVIEW_PATH = '/theoretical-challenge/corrections/integrity';

/**
 * The professor's own theoretical challenges, to name each attempt and to filter by challenge:
 * our service only knows the challenge id. One page of the engine's largest size is enough for a
 * professor's catalogue; an attempt whose challenge is not on it shows a generic name.
 */
export const OWN_THEORETICAL_CHALLENGES_PATH =
  '/engine-challenge/challenges?type=THEORETICAL&includeArchived=true&page=0&size=100';

/** Reads the flagged integrity review queue and its event/snapshot detail (HU115). */
@Injectable({ providedIn: 'root' })
export class IntegrityReviewService {
  private readonly http = inject(HttpGenericService);
  readonly challengeId = signal('');
  readonly page = signal(0);
  readonly size = signal(10);

  /** The review page shows a failed queue in its own error state, so it raises no global toast. */
  readonly list = this.http.resource<IntegrityReviewList>(() => {
    const params = new URLSearchParams({
      page: String(this.page()),
      size: String(this.size()),
      status: 'OPEN',
    });
    const challengeId = this.challengeId().trim();
    if (challengeId) params.set('challenge_id', challengeId);
    return { url: `${INTEGRITY_REVIEW_PATH}?${params.toString()}`, context: skipErrorToast() };
  });

  /**
   * Only names the attempts: when it fails each one shows a generic name, so the read raises no
   * global toast.
   */
  readonly challenges = this.http.resource<ChallengeResponse>(() => ({
    url: OWN_THEORETICAL_CHALLENGES_PATH,
    context: skipErrorToast(),
  }));

  /** Challenge id to its current title; empty while the engine has not answered or failed. */
  readonly challengeTitles = computed(
    () =>
      new Map(
        (valueOr(this.challenges, undefined)?.content ?? []).map(challenge => [
          challenge.id,
          challenge.title,
        ]),
      ),
  );

  /**
   * One flagged attempt with its events and snapshots. The detail page shows a failed read in its
   * own error state (an evaluation of another professor answers 403), so it raises no toast.
   */
  detail(evaluationId: () => string): HttpResourceRef<IntegrityReviewDetail | undefined> {
    return this.http.resource<IntegrityReviewDetail>(() => {
      const id = evaluationId();
      return id
        ? { url: `${INTEGRITY_REVIEW_PATH}/${encodeURIComponent(id)}`, context: skipErrorToast() }
        : undefined;
    });
  }
}
