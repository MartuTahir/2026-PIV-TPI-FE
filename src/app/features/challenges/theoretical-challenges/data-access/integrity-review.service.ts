import type { HttpResourceRef } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';

import { HttpGenericService, skipErrorToast } from '../../../../core/http';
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
   * Resolving the last attempt of the last page leaves that page empty while others still hold
   * pending ones: going back to the last page that exists keeps the queue reviewable.
   */
  private readonly keepPageInRange = effect(() => {
    const result = this.list.value();
    if (!result || result.items.length > 0 || result.total === 0) return;
    const lastPage = Math.max(0, Math.ceil(result.total / this.size()) - 1);
    if (this.page() > lastPage) this.page.set(lastPage);
  });

  readonly challenges = this.http.resource<ChallengeResponse>(
    () => OWN_THEORETICAL_CHALLENGES_PATH,
  );

  /** Challenge id to its current title; empty while the engine has not answered. */
  readonly challengeTitles = computed(
    () =>
      new Map(
        (this.challenges.value()?.content ?? []).map(challenge => [challenge.id, challenge.title]),
      ),
  );

  detail(evaluationId: () => string): HttpResourceRef<IntegrityReviewDetail | undefined> {
    return this.http.resource<IntegrityReviewDetail>(() => {
      const id = evaluationId();
      return id
        ? { url: `${INTEGRITY_REVIEW_PATH}/${encodeURIComponent(id)}`, context: skipErrorToast() }
        : undefined;
    });
  }
}
