import { Injectable, inject } from '@angular/core';
import { HttpResourceRef } from '@angular/common/http';

import { HttpGenericService, skipErrorToast } from '../../../core/http';

import { SalesPeriod, SalesSummary } from './sales-summary.models';

/**
 * Sales summary of one course for the professor's "Resumen de ventas" screen.
 *
 * It does not set `SKIP_CASE_CONVERSION`: tpi-market answers in snake_case
 * (`total_coins_spent`, `confirmed_orders`, ...) and the global case-converter
 * interceptor turns the keys into camelCase.
 */
@Injectable({ providedIn: 'root' })
export class SalesSummaryService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query for the summary of `courseId()` in `period()`. Stays idle
   * while there is no course id, and re-fetches whenever either changes. `from`
   * and `to` are sent only when set. Quiet on failure: the screen shows its own error state.
   */
  salesSummaryResource(
    courseId: () => string | undefined,
    period: () => SalesPeriod = () => ({}),
  ): HttpResourceRef<SalesSummary | undefined> {
    return this.httpService.resource<SalesSummary>(() => {
      const id = courseId();
      if (!id) {
        return undefined;
      }
      const { from, to } = period();
      const params: Record<string, string> = {};
      if (from) {
        params['from'] = from;
      }
      if (to) {
        params['to'] = to;
      }
      return {
        url: `/api/market/courses/${encodeURIComponent(id)}/sales/summary`,
        params,
        context: skipErrorToast(),
      };
    });
  }
}
