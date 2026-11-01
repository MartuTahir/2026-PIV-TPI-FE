import { Injectable, inject } from '@angular/core';
import { HttpResourceRef } from '@angular/common/http';

import { HttpGenericService, skipErrorToast } from '../../../core/http';

import {
  SalesHistoryPage,
  SalesHistoryQuery,
  SalesPeriod,
  SalesSummary,
} from './sales-summary.models';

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

  /**
   * Reactive query for the purchase history of `courseId()`: who bought what and when, with the
   * totals and the buyers and items of the filtered period. Idle without a course id; only the
   * filters that are set are sent.
   */
  salesHistoryResource(
    courseId: () => string | undefined,
    query: () => SalesHistoryQuery,
  ): HttpResourceRef<SalesHistoryPage | undefined> {
    return this.httpService.resource<SalesHistoryPage>(() => {
      const id = courseId();
      if (!id) {
        return undefined;
      }
      const { from, to, studentId, item, sort, page, size } = query();
      const params: Record<string, string> = {
        page: String(page ?? 0),
        size: String(size ?? 10),
        sort: sort ?? 'purchased_at,desc',
      };
      if (from) params['from'] = from;
      if (to) params['to'] = to;
      if (studentId) params['student_id'] = studentId;
      const [kind, itemId] = item?.split(':') ?? [];
      if (itemId) params[kind === 'chest' ? 'chest_id' : 'offer_id'] = itemId;
      // The panel shows its own error with a retry, so the interceptor stays quiet.
      return {
        url: `/api/market/courses/${encodeURIComponent(id)}/sales/history`,
        params,
        context: skipErrorToast(),
      };
    });
  }
}
