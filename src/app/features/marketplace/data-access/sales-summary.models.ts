/** Why an order did not complete, as reported by tpi-market. */
export type SalesFailureReason =
  'INSUFFICIENT_FUNDS' | 'ITEM_PROVISION_FAILED' | 'HOLD_NOT_SETTLED' | 'EXPIRED' | 'REJECTED';

/** Sales of one offer inside the requested period. */
export interface SalesSummaryOffer {
  readonly offerId: number;
  /** Null when the offer has no custom name. */
  readonly offerName: string | null;
  readonly unitsSold: number;
  readonly coinsSpent: number;
}

/** How many orders failed for one reason. */
export interface SalesSummaryFailure {
  readonly reason: SalesFailureReason;
  readonly count: number;
}

/**
 * Sales figures of one course, as returned by tpi-market
 * `GET /api/market/courses/{courseId}/sales/summary`. An empty period yields
 * zeros and empty lists, not an error.
 */
export interface SalesSummary {
  readonly courseId: string;
  /** Inclusive start of the period, `yyyy-MM-dd`; null when open. */
  readonly from: string | null;
  /** Inclusive end of the period, `yyyy-MM-dd`; null when open. */
  readonly to: string | null;
  readonly totalCoinsSpent: number;
  readonly confirmedOrders: number;
  readonly failedOrders: number;
  /** Sorted by units sold, descending. */
  readonly offers: readonly SalesSummaryOffer[];
  /** Sorted by count, descending. */
  readonly failures: readonly SalesSummaryFailure[];
}

/** Optional inclusive bounds of the period, `yyyy-MM-dd`; empty or missing means open. */
export interface SalesPeriod {
  readonly from?: string;
  readonly to?: string;
}
