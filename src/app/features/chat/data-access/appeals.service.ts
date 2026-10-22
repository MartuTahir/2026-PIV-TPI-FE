import { Injectable, inject, Signal, signal } from '@angular/core';
import { HttpResourceRef } from '@angular/common/http';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import {
  type AppealQueueItem,
  type AppealResolutionPayload,
  type AppealResolutionResult,
  readAppealQueue,
} from './appeals.models';

const APPEALS_API = '/notifications/chat/professor';

/**
 * Data-access service for moderation appeals review by professors (HU 4/7).
 */
@Injectable({ providedIn: 'root' })
export class AppealsService {
  private readonly http = inject(HttpGenericService);

  /**
   * Declarative Signal-based query for pending appeals of a course using httpResource.
   *
   * @param courseId Signal emitting the unique course identifier.
   * @param status Signal emitting the appeal status filter (defaults to PENDING).
   * @returns HttpResourceRef containing the list of appeals.
   */
  getAppealsResource(
    courseId: Signal<string | null>,
    status: Signal<string> = signal('PENDING'),
  ): HttpResourceRef<AppealQueueItem[] | undefined> {
    return this.http.resource<AppealQueueItem[]>(
      () => {
        const id = courseId();
        if (!id) {
          return undefined;
        }
        return {
          url: `${APPEALS_API}/courses/${id}/appeals?status=${status()}`,
        };
      },
      { parse: readAppealQueue },
    );
  }

  /**
   * Imperative GET query for appeals of a course.
   *
   * @param courseId Course UUID.
   * @param status Status filter (defaults to PENDING).
   * @returns Observable with the appeals queue items.
   */
  getAppeals(courseId: string, status = 'PENDING'): Observable<AppealQueueItem[]> {
    return this.http.get<AppealQueueItem[]>(`${APPEALS_API}/courses/${courseId}/appeals`, {
      params: { status },
    });
  }

  /**
   * Submits a professor verdict for an appeal (HU 4/7 - T03 / T06).
   *
   * @param appealId Unique appeal identifier.
   * @param payload Verdict payload containing resolutionStatus and comment.
   * @returns Observable with the resolution result.
   */
  resolveAppeal(
    appealId: string,
    payload: AppealResolutionPayload,
  ): Observable<AppealResolutionResult> {
    return this.http.patch<AppealResolutionResult, AppealResolutionPayload>(
      `${APPEALS_API}/appeals/${appealId}/resolve`,
      payload,
    );
  }
}
