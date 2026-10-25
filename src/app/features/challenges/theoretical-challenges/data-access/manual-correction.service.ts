import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { skipErrorToast } from '../../../../core/interceptors/auth.interceptor';

import {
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

  /** The pending open answers of the professor's contents, oldest first. */
  readonly pending = this.httpService.resource<PendingCorrection[]>(() => PENDING_CORRECTIONS_PATH);

  /** How many answers wait in each content. */
  readonly pendingByContent = this.httpService.resource<PendingByContent[]>(
    () => PENDING_BY_CONTENT_PATH,
  );

  /**
   * Settles the grade of one open answer. Grading is an imperative mutation,
   * so it stays an Observable. The correction page shows its own error, so the global toast
   * stays quiet.
   * @param correctionId the answer to grade
   * @param points the grade out of 100
   * @param reason the mandatory reason when re-grading an already settled score (HU34)
   * @returns the settled grade
   */
  settle(
    correctionId: string,
    points: number,
    reason?: string | null,
  ): Observable<SettledCorrection> {
    const payload: SettleCorrectionRequest =
      reason != null && reason.trim().length > 0 ? { points, reason: reason.trim() } : { points };
    return this.httpService.post<SettledCorrection, SettleCorrectionRequest>(
      settleCorrectionEndpoint(correctionId),
      payload,
      { context: skipErrorToast() },
    );
  }

  /**
   * Retrieves the full audit history of an open answer (HU34).
   * @param correctionId the answer whose history is requested
   * @returns an Observable of the history entries in chronological order
   */
  history(correctionId: string): Observable<CorrectionHistoryEntry[]> {
    return this.httpService.get<CorrectionHistoryEntry[]>(correctionHistoryEndpoint(correctionId));
  }

  /** Reloads the queue and the counts after a grade is settled. */
  reload(): void {
    this.pending.reload();
    this.pendingByContent.reload();
  }
}
