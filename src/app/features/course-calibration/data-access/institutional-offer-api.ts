import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { failureAnswer } from './calibration.models';
import { coursePath, QUIET_WIRE } from './course-calibration-api';

/** `NONE` when the admin offers nothing; `PENDING` until the teacher answers the current template. */
export type OfferStatus = 'NONE' | 'PENDING' | 'ACCEPTED' | 'REJECTED';

/** What the teacher answers to the institutional calibration offered to the course. */
export type OfferDecision = 'ACCEPTED' | 'REJECTED';

/** `GET .../institutional-calibration/offer`: the current template and what the course decided. */
export interface InstitutionalOffer {
  rubric_version_id: string | null;
  status: OfferStatus;
  decided_at: string | null;
}

/** Code of the 409 when the template changed since the teacher was shown it. */
export const OFFER_STALE_CODE = 'LLM_INSTITUTIONAL_OFFER_STALE';

/**
 * The institutional calibration the admin offers to a course, and the teacher's answer, so the
 * offer stops being asked once it is decided. Quiet: the flow keeps going without the offer.
 */
@Injectable({ providedIn: 'root' })
export class InstitutionalOfferService {
  private readonly http = inject(HttpGenericService);

  offer(courseId: string): Observable<InstitutionalOffer> {
    return this.http.get<InstitutionalOffer>(
      `${coursePath(courseId)}/institutional-calibration/offer`,
      QUIET_WIRE,
    );
  }

  /** Saves the answer about the template shown; a 409 means it is no longer the current one. */
  decide(
    courseId: string,
    decision: OfferDecision,
    rubricVersionId: string,
  ): Observable<InstitutionalOffer> {
    return this.http.put<InstitutionalOffer>(
      `${coursePath(courseId)}/institutional-calibration/decision`,
      { decision, rubric_version_id: rubricVersionId },
      QUIET_WIRE,
    );
  }
}

/** @returns whether the server refused the decision because the offered template changed */
export function isStaleOffer(failure: unknown): boolean {
  const answer = failureAnswer(failure);
  return answer?.status === 409 && answer.body?.['code'] === OFFER_STALE_CODE;
}
