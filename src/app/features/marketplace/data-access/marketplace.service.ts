import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, Signal, inject } from '@angular/core';

import { HttpGenericService } from '../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { MarketplaceItemType, MarketplaceOffer } from './marketplace.models';

/** Legacy placeholder shape used by the auctions and inventory scaffolds. */
export interface MarketplaceItem {
  readonly id: string;
  readonly name?: string;
  readonly description?: string;
  readonly [key: string]: unknown;
}

/**
 * Typed access to the student storefront exposed by Mercado.
 */
@Injectable({ providedIn: 'root' })
export class MarketplaceService {
  private readonly httpService = inject(HttpGenericService);

  /** Creates the legacy placeholder resource only when a scaffold page actually needs it. */
  items(): HttpResourceRef<MarketplaceItem[] | undefined> {
    return this.httpService.resource<MarketplaceItem[]>(() => '/v1/marketplace');
  }

  /** Loads the active offers of one course and reacts to course or category changes. */
  catalog(
    courseId: Signal<string | undefined>,
    itemType?: Signal<MarketplaceItemType | undefined>,
  ): HttpResourceRef<MarketplaceOffer[] | undefined> {
    return this.httpService.resource<MarketplaceOffer[]>(() => {
      const currentCourseId = courseId();
      if (!currentCourseId) {
        return undefined;
      }

      const currentItemType = itemType?.();
      const query = currentItemType ? `?itemType=${encodeURIComponent(currentItemType)}` : '';
      return {
        url: `/api/market/courses/${encodeURIComponent(currentCourseId)}/catalog${query}`,
        context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
      };
    });
  }
}
