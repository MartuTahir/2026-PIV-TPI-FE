import { ItemType } from './catalog-manage.models';
import { PageMetadata } from './course-goals-manage.models';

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

/** Order of the purchase history (`sort` query param of `GET /sales/history`). */
export type SalesHistorySort =
  'purchased_at,desc' | 'purchased_at,asc' | 'coins_spent,desc' | 'coins_spent,asc';

/** Figures of a filtered set of purchases: the whole set, not only the page in view. */
export interface SalesHistoryTotals {
  readonly orders: number;
  readonly units: number;
  readonly coinsSpent: number;
}

/** One confirmed purchase (a direct offer or a chest) with its buyer. */
export interface SalesHistoryEntry {
  readonly orderId: number;
  readonly orderRef?: string | null;
  readonly studentId: string;
  /** Name from the cohort roster; `null` when the roster cannot resolve it. */
  readonly displayName?: string | null;
  readonly orderKind: 'DIRECT' | 'CHEST';
  readonly offerId?: number | null;
  readonly chestId?: number | null;
  readonly itemName?: string | null;
  /** `null` for a chest. */
  readonly itemType?: ItemType | null;
  readonly units: number;
  readonly coinsSpent: number;
  readonly purchasedAt: string;
}

/** A buyer of the period with their totals, for the person filter and ranking. */
export interface SalesHistoryStudentFacet extends SalesHistoryTotals {
  readonly studentId: string;
  readonly displayName?: string | null;
}

/** An offer or chest bought in the period with its totals, for the item filter. */
export interface SalesHistoryItemFacet extends SalesHistoryTotals {
  readonly orderKind: 'DIRECT' | 'CHEST';
  readonly offerId?: number | null;
  readonly chestId?: number | null;
  readonly itemName?: string | null;
}

/** Page of `GET /api/market/courses/{courseId}/sales/history`. */
export interface SalesHistoryPage {
  readonly content: readonly SalesHistoryEntry[];
  readonly page: PageMetadata;
  readonly totals: SalesHistoryTotals;
  readonly facets: {
    readonly students: readonly SalesHistoryStudentFacet[];
    readonly items: readonly SalesHistoryItemFacet[];
  };
}

/** Filters of the purchase history; the item is `offer:<id>` or `chest:<id>`. */
export interface SalesHistoryQuery extends SalesPeriod {
  readonly studentId?: string;
  readonly item?: string;
  readonly sort?: SalesHistorySort;
  readonly page?: number;
  readonly size?: number;
}

/** Select value of an item facet: `offer:<id>` or `chest:<id>`. */
export function salesItemKey(
  item: Pick<SalesHistoryItemFacet, 'orderKind' | 'offerId' | 'chestId'>,
): string {
  return item.orderKind === 'CHEST' ? `chest:${item.chestId}` : `offer:${item.offerId}`;
}
