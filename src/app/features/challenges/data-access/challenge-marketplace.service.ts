import { HttpParams, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../core/http';
import {
  MARKETPLACE_MAX_PAGE_SIZE,
  MarketplaceFilters,
  MarketplacePage,
} from '../types/challenge-marketplace';

/**
 * Data access for the professors' challenge marketplace (G09-HU46, Tema 03 - Motor).
 * Only the catalog read lives here; publishing and copying are separate slices.
 */
@Injectable({ providedIn: 'root' })
export class ChallengeMarketplaceService {
  private readonly httpService = inject(HttpGenericService);
  private readonly endpoint = '/engine-challenge/challenges/marketplace';

  /**
   * Reactive catalog page that re-fetches whenever the signals read by `filtersFn` change.
   *
   * @param filtersFn Returns the current filters, or `undefined` to skip the request.
   */
  getMarketplaceResource(
    filtersFn: () => MarketplaceFilters | undefined,
  ): HttpResourceRef<MarketplacePage | undefined> {
    return this.httpService.resource<MarketplacePage>(() => {
      const filters = filtersFn();
      return filters ? { url: this.endpoint, params: this.buildParams(filters) } : undefined;
    });
  }

  /**
   * Serializes the filters into query parameters. Query parameters are not touched by the
   * case-converter interceptor, so the wire names are written in snake_case here.
   */
  private buildParams(filters: MarketplaceFilters): HttpParams {
    let params = new HttpParams()
      .set('page', Math.max(0, Math.trunc(filters.page)))
      .set('size', clampSize(filters.size));
    const title = filters.title?.trim();
    if (title) {
      params = params.set('title', title);
    }
    if (filters.difficulty && filters.difficulty !== 'ALL') {
      params = params.set('difficulty', filters.difficulty);
    }
    const authorId = filters.authorId?.trim();
    if (authorId) {
      params = params.set('author_id', authorId);
    }
    return params;
  }
}

/** Keeps the page size inside the range the engine accepts, so a bad value never reaches it. */
function clampSize(size: number): number {
  if (!Number.isFinite(size)) {
    return MARKETPLACE_MAX_PAGE_SIZE;
  }
  return Math.min(MARKETPLACE_MAX_PAGE_SIZE, Math.max(1, Math.trunc(size)));
}
