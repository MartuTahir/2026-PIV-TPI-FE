import { Injectable, InjectionToken, computed, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService, valueOr } from '../../../../core/http';
import { skipErrorToast } from '../../../../core/interceptors/auth.interceptor';
import { ChallengeResponse } from '../../types/challenge-response';

import { OWN_THEORETICAL_CHALLENGES_PATH } from './integrity-review.service';
import {
  AcceptSuggestionRequest,
  CorrectionHistoryEntry,
  PendingByContent,
  PendingCorrection,
  SettleCorrectionRequest,
  SettledCorrection,
} from './manual-correction.models';

/** Base path of the professor's manual correction queue (HU36). */
export const CORRECTIONS_PATH = '/theoretical-challenge/corrections';

/** The professor's pending open answers, oldest first (HU36 CA1). */
export const PENDING_CORRECTIONS_PATH = `${CORRECTIONS_PATH}/pending`;

/**
 * HU123: the queue with the answers already graded, each in its place, so the
 * professor sees the progress and every answer keeps its number after a reload.
 */
export const QUEUE_WITH_GRADED_PATH = `${PENDING_CORRECTIONS_PATH}?include_graded=true`;

/** How many answers wait in each of the professor's contents (HU36 extra). */
export const PENDING_BY_CONTENT_PATH = `${PENDING_CORRECTIONS_PATH}/count`;

/**
 * Builds the endpoint that settles one open answer (HU36 CA2).
 * @param correctionId the answer to grade, as the queue returned it
 * @returns the `POST /corrections/{id}` endpoint
 */
export const settleCorrectionEndpoint = (correctionId: string): string =>
  `${CORRECTIONS_PATH}/${correctionId}`;

/**
 * Builds the endpoint that settles an answer with its Tema 07 suggestion (HU91, HU123).
 * @param correctionId the answer to grade, as the queue returned it
 * @returns the `POST /corrections/{id}/accept-suggestion` endpoint
 */
export const acceptSuggestionEndpoint = (correctionId: string): string =>
  `${CORRECTIONS_PATH}/${correctionId}/accept-suggestion`;

/**
 * The feedback as it travels: trimmed, and left out when blank.
 * @param feedback what the professor wrote, if anything
 * @returns the body fragment with the feedback, or an empty one
 */
const feedbackOf = (feedback: string | null | undefined): { teacherFeedback?: string } => {
  const text = feedback?.trim();
  return text ? { teacherFeedback: text } : {};
};

/**
 * Builds the endpoint that retrieves the audit history of an open answer (HU34).
 * @param correctionId the answer whose history is requested
 * @returns the `GET /corrections/{id}/history` endpoint
 */
export const correctionHistoryEndpoint = (correctionId: string): string =>
  `${CORRECTIONS_PATH}/${correctionId}/history`;

/**
 * Whether the service already answers the correction history (HU34). The back
 * does not implement `GET /corrections/{id}/history` yet, so the "Historial"
 * action stays hidden instead of failing; switch the default to `true` when it ships.
 */
export const CORRECTION_HISTORY_AVAILABLE = new InjectionToken<boolean>(
  'CORRECTION_HISTORY_AVAILABLE',
  { factory: (): boolean => false },
);

/**
 * Access to the professor's manual correction queue. The queue is anonymous
 * (HU56): nothing here reads or sends who the student is.
 */
@Injectable({ providedIn: 'root' })
export class ManualCorrectionService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * The pending open answers of the professor's contents, oldest first. The queue page shows a
   * failed read in its own error state, and also re-reads it on a clock, so it raises no toast.
   */
  readonly pending = this.httpService.resource<PendingCorrection[]>(() => ({
    url: QUEUE_WITH_GRADED_PATH,
    context: skipErrorToast(),
  }));

  /** How many answers wait in each content; like the queue, a failure raises no toast. */
  readonly pendingByContent = this.httpService.resource<PendingByContent[]>(() => ({
    url: PENDING_BY_CONTENT_PATH,
    context: skipErrorToast(),
  }));

  /**
   * HU123: the professor's theoretical challenges, to name each group of the
   * queue. Our service only knows the challenge id, so the name comes from the
   * engine; it is asked only once some answer carries one. Without it each group shows its
   * position, so a failure raises no toast.
   */
  private readonly challenges = this.httpService.resource<ChallengeResponse>(() =>
    (valueOr(this.pending, undefined) ?? []).some(item => item.challengeId)
      ? { url: OWN_THEORETICAL_CHALLENGES_PATH, context: skipErrorToast() }
      : undefined,
  );

  /**
   * HU123: each challenge by id, with its title and the period it was open to take; empty
   * while the engine has not answered or when it failed (each group then shows its position).
   */
  readonly challengesById = computed(
    () =>
      new Map(
        (valueOr(this.challenges, undefined)?.content ?? []).map(challenge => [
          challenge.id,
          challenge,
        ]),
      ),
  );

  /**
   * Settles the grade of one open answer. Grading is an imperative mutation,
   * so it stays an Observable. The correction page shows its own error, so the global toast
   * stays quiet.
   * @param correctionId the answer to grade
   * @param points the grade out of 100
   * @param reason the mandatory reason when re-grading an already settled score (HU34)
   * @param teacherFeedback HU123: what the student reads; blank, a re-grade keeps the previous one
   * @returns the settled grade
   */
  settle(
    correctionId: string,
    points: number,
    reason?: string | null,
    teacherFeedback?: string | null,
  ): Observable<SettledCorrection> {
    const payload: SettleCorrectionRequest = {
      ...(reason != null && reason.trim().length > 0
        ? { points, reason: reason.trim() }
        : { points }),
      ...feedbackOf(teacherFeedback),
    };
    return this.httpService.post<SettledCorrection, SettleCorrectionRequest>(
      settleCorrectionEndpoint(correctionId),
      payload,
      { context: skipErrorToast() },
    );
  }

  /**
   * Settles the grade Tema 07 suggests (HU123). The service answers 409 when
   * the answer has no suggestion, already has a grade or its deadline passed. Like
   * {@link settle}, the page shows its own error, so the global toast stays quiet.
   * @param correctionId the answer to grade
   * @param teacherFeedback what the student reads; blank, the student sees no text
   * @returns the settled grade
   */
  acceptSuggestion(
    correctionId: string,
    teacherFeedback?: string | null,
  ): Observable<SettledCorrection> {
    return this.httpService.post<SettledCorrection, AcceptSuggestionRequest>(
      acceptSuggestionEndpoint(correctionId),
      feedbackOf(teacherFeedback),
      { context: skipErrorToast() },
    );
  }

  /**
   * Retrieves the full audit history of an open answer (HU34).
   * @param correctionId the answer whose history is requested
   * @returns an Observable of the history entries in chronological order
   */
  history(correctionId: string): Observable<CorrectionHistoryEntry[]> {
    // The history drawer shows a failed read in its own callout.
    return this.httpService.get<CorrectionHistoryEntry[]>(correctionHistoryEndpoint(correctionId), {
      context: skipErrorToast(),
    });
  }

  /** Reloads the queue and the counts after a grade is settled. */
  reload(): void {
    this.pending.reload();
    this.pendingByContent.reload();
  }
}
