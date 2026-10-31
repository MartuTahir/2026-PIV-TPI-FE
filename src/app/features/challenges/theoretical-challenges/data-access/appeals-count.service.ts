import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../core/http';
import { inlineErrors } from '../../data-access/challenge-error-message';

import { APPEALS_COUNT_PATH } from './appeal-queue.service';
import { PendingAppealCount } from './appeal.models';

/**
 * Counts the appealed questions waiting for review in a theoretical quiz.
 */
@Injectable({ providedIn: 'root' })
export class AppealsCountService {
  private readonly http = inject(HttpGenericService);

  /**
   * Reactive count of the pending appeals of one content.
   * It uses HttpGenericService.resource() and keeps the global toast quiet on failure.
   * Without a contentId() it sends no request.
   */
  resource(
    contentId: () => string | undefined,
    cohortId?: () => string | undefined,
  ): HttpResourceRef<PendingAppealCount | undefined> {
    return this.http.resource<PendingAppealCount>(() => {
      const id = contentId()?.trim();
      return id
        ? {
            url: APPEALS_COUNT_PATH,
            params: { content_id: id, ...(cohortId?.() ? { cohortId: cohortId()! } : {}) },
            context: inlineErrors(),
          }
        : undefined;
    });
  }
}
