import type { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';

import { HttpGenericService } from '../../../../core/http';

import { IntegrityReviewDetail, IntegrityReviewList } from './integrity-review.models';

export const INTEGRITY_REVIEW_PATH = '/theoretical-challenge/corrections/integrity';

/** Reads the flagged integrity review queue and its event/snapshot detail (HU115). */
@Injectable({ providedIn: 'root' })
export class IntegrityReviewService {
  private readonly http = inject(HttpGenericService);
  readonly contentId = signal('');
  readonly page = signal(0);
  readonly size = signal(10);

  readonly list = this.http.resource<IntegrityReviewList>(() => {
    const params = new URLSearchParams({
      page: String(this.page()),
      size: String(this.size()),
      status: 'OPEN',
    });
    const contentId = this.contentId().trim();
    if (contentId) params.set('content_id', contentId);
    return `${INTEGRITY_REVIEW_PATH}?${params.toString()}`;
  });

  detail(evaluationId: () => string): HttpResourceRef<IntegrityReviewDetail | undefined> {
    return this.http.resource<IntegrityReviewDetail>(() => {
      const id = evaluationId();
      return id ? `${INTEGRITY_REVIEW_PATH}/${encodeURIComponent(id)}` : undefined;
    });
  }
}
