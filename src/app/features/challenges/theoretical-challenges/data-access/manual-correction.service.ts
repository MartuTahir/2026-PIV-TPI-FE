import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';

import {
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
 * Converts a grade typed in the content's scale to the 0-100 score the service
 * stores (HU71): with scale 10 the professor types 7.5 and the service gets 75.
 * @param typed the grade as typed
 * @param gradeScale the content's scale, 10 or 100
 * @returns the score out of 100, rounded to 2 decimals
 */
export const toServiceScale = (typed: number, gradeScale: number): number =>
  Math.round(((typed * 100) / gradeScale) * 100) / 100;

/**
 * Converts a 0-100 score to the content's scale for display (HU71).
 * @param points the score out of 100
 * @param gradeScale the content's scale, 10 or 100
 * @returns the score in the content's scale, rounded to 2 decimals
 */
export const toGradeScale = (points: number, gradeScale: number): number =>
  Math.round(((points * gradeScale) / 100) * 100) / 100;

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
   * so it stays an Observable.
   * @param correctionId the answer to grade
   * @param points the grade out of 100
   * @returns the settled grade
   */
  settle(correctionId: string, points: number): Observable<SettledCorrection> {
    return this.httpService.post<SettledCorrection, SettleCorrectionRequest>(
      settleCorrectionEndpoint(correctionId),
      { points },
    );
  }

  /** Reloads the queue and the counts after a grade is settled. */
  reload(): void {
    this.pending.reload();
    this.pendingByContent.reload();
  }
}
