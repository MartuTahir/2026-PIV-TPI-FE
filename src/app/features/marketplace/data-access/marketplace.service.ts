import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, Signal, inject } from '@angular/core';

import { HttpGenericService } from '../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { MarketplaceItemType, MarketplaceOffer } from './marketplace.models';

/**
 * Typed access to the student storefront exposed by Mercado.
 */
@Injectable({ providedIn: 'root' })
export class MarketplaceService {
  private readonly httpService = inject(HttpGenericService);

  /** @deprecated Kept temporarily while the catalog placeholder is replaced. */
  readonly items = this.httpService.resource<unknown[]>(() => '/v1/marketplace');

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
