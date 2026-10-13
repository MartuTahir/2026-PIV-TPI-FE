import { HttpContext, HttpParams, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  MARKETPLACE_MAX_PAGE_SIZE,
  MarketplaceFilters,
  MarketplacePage,
  MarketplacePreview,
  MarketplaceSharing,
} from '../types/challenge-marketplace';

/**
 * Data access for the professors' challenge marketplace (G09-HU46, Tema 03 - Motor).
 * Reads the catalog and publishes or withdraws an owned challenge; copying is a separate slice.
 */
@Injectable({ providedIn: 'root' })
export class ChallengeMarketplaceService {
  private readonly httpService = inject(HttpGenericService);
  private readonly endpoint = '/engine-challenge/challenges/marketplace';
  private readonly challengesEndpoint = '/engine-challenge/challenges';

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

  /** Reactive preview of one active publication; an undefined id skips the request. */
  getPreviewResource(
    idFn: () => string | undefined,
  ): HttpResourceRef<MarketplacePreview | undefined> {
    return this.httpService.resource<MarketplacePreview>(() => {
      const id = idFn();
      return id ? { url: `${this.endpoint}/${encodeURIComponent(id)}/preview` } : undefined;
    });
  }

  /**
   * Shares an owned theoretical challenge in the marketplace. Publishing an already shared,
   * unchanged challenge returns the same publication.
   */
  publish(challengeId: string): Observable<MarketplaceSharing> {
    return this.httpService.put<MarketplaceSharing>(this.sharingUrl(challengeId), null, {
      context: inlineErrors(),
    });
  }

  /** Withdraws the publication; withdrawing a challenge that is not shared changes nothing. */
  withdraw(challengeId: string): Observable<void> {
    return this.httpService.delete<void>(this.sharingUrl(challengeId), { context: inlineErrors() });
  }

  private sharingUrl(challengeId: string): string {
    return `${this.challengesEndpoint}/${encodeURIComponent(challengeId)}/sharing`;
  }

  /** Serializes the filters into the query parameter names the engine expects. */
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
    const author = filters.author?.trim();
    if (author) {
      params = params.set('author', author);
    }
    return params;
  }
}

/**
 * The catalog page announces each sharing failure in place with its cause, so the global
 * toast (which would repeat the engine's English detail) stays quiet.
 */
function inlineErrors(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

/** Keeps the page size inside the range the engine accepts, so a bad value never reaches it. */
function clampSize(size: number): number {
  if (!Number.isFinite(size)) {
    return MARKETPLACE_MAX_PAGE_SIZE;
  }
  return Math.min(MARKETPLACE_MAX_PAGE_SIZE, Math.max(1, Math.trunc(size)));
}
