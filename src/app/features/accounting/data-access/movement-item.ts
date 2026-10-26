import { HttpContext } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import type { ItemKind } from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import type { WalletMovement } from './accounting-movements';
import { itemArt } from './item-art';
import { readAllPages } from './read-all-pages';

/** One order of the own Mercado history (`GET /market/orders`), with the fields read here. */
export interface BackendMarketOrder {
  /** Mercado's own id, a number: not the UUID the Accounting ledger keeps. */
  orderId: number | string;
  /**
   * UUID Mercado sends to Accounting for the order, the `sourceReferenceId` of its debit
   * (tpi-market#253). Missing until that version of Mercado is deployed.
   */
  orderRef?: string | null;
  coinPrice: number;
  /** e.g. `CONFIRMED`; only confirmed orders charged coins. */
  status: string;
  /** Date-time in UTC: with a trailing `Z` since tpi-market#253, without a zone before. */
  createdAt: string;
  /** Name the offer was published with; old orders may omit it. */
  customName?: string | null;
  /** Catalog type of the item bought, e.g. `SHIELD`; old orders may omit it. */
  itemType?: string | null;
}

/**
 * Page of the own Mercado orders (`PageResponseDto`): unlike the Accounting histories, the
 * counters are nested under `page`, not in the root.
 */
export interface BackendMarketOrdersPage {
  content: BackendMarketOrder[];
  page?: {
    /** Zero-based index of the page. */
    number: number;
    /** Page size requested. */
    size: number;
    totalElements: number;
    totalPages: number;
  };
}

/** Item a purchase movement bought, as its detail shows it. */
export interface MovementItem {
  /** Name of the item, or null when Mercado does not send it. */
  name: string | null;
  /** Sprite of the item. */
  kind: ItemKind;
}

/** Most orders Mercado returns in one page. */
export const MARKET_ORDERS_PAGE_SIZE = 100;

/**
 * Longest time between an order and the debit it causes. Mercado charges the coins once it
 * confirms the order, a few seconds after creating it.
 */
const CHARGE_WINDOW_MS = 2 * 60 * 1000;

/**
 * Item a Mercado order bought.
 * @param order order as Mercado sends it
 * @returns its name (null when blank) and its sprite
 */
export function toMovementItem(order: BackendMarketOrder): MovementItem {
  const name = order.customName?.trim() ?? '';
  return { name: name === '' ? null : name, kind: itemArt(order.itemType ?? undefined).kind };
}

/**
 * Pairs each purchase with the Mercado order that caused it.
 *
 * A purchase whose `orderId` (the ledger's `sourceReferenceId`) is the `orderRef` of an order
 * takes that order. Orders without `orderRef` come from a Mercado deployed before tpi-market#253,
 * and the purchases left are paired with them by price and time instead: every confirmed order
 * makes exactly one debit of its price, a few seconds later. Oldest first, each purchase takes the
 * oldest confirmed order of its price created up to `CHARGE_WINDOW_MS` before it that no earlier
 * purchase took. A purchase with no such order gets none, so the detail leaves the item out
 * instead of guessing. Drop this fallback once every environment sends `orderRef`.
 *
 * @param movements wallet movements of one course, in any order
 * @param orders own Mercado orders of the same course, in any order
 * @returns the order of each paired purchase, by movement id
 */
export function matchPurchaseOrders(
  movements: readonly WalletMovement[],
  orders: readonly BackendMarketOrder[],
): Map<string, BackendMarketOrder> {
  const pairs = new Map<string, BackendMarketOrder>();
  const byRef = new Map(
    orders.flatMap(order => (order.orderRef ? [[order.orderRef.toLowerCase(), order]] : [])),
  );
  const unpaired: WalletMovement[] = [];
  for (const movement of movements) {
    if (movement.orderId === null) {
      continue;
    }
    const order = byRef.get(movement.orderId.toLowerCase());
    if (order) {
      pairs.set(movement.id, order);
    } else {
      unpaired.push(movement);
    }
  }

  // Fallback for orders without `orderRef`: an order that has one belongs to its debit only.
  const pending = orders
    .filter(order => !order.orderRef && order.status === 'CONFIRMED')
    .map(order => ({ order, at: orderTime(order.createdAt) }))
    .filter(({ at }) => !Number.isNaN(at))
    .sort((a, b) => a.at - b.at);
  const purchases = unpaired.sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
  for (const purchase of purchases) {
    const charged = purchase.occurredAt.getTime();
    const index = pending.findIndex(
      ({ order, at }) =>
        Number(order.coinPrice) === -purchase.amount &&
        at <= charged &&
        charged - at <= CHARGE_WINDOW_MS,
    );
    if (index !== -1) {
      pairs.set(purchase.id, pending[index].order);
      pending.splice(index, 1);
    }
  }
  return pairs;
}

/** Epoch millis of a Mercado date-time, read as UTC when it carries no zone. */
function orderTime(text: string): number {
  return Date.parse(/(Z|[+-]\d{2}:?\d{2})$/.test(text) ? text : `${text}Z`);
}

/**
 * Reads the own Mercado orders of a course, so the purchases of the wallet can name the item
 * they bought. Calls carry `SKIP_ERROR_TOAST`: without the orders the detail just leaves the
 * item out, it is not an error the student has to act on.
 */
@Injectable({ providedIn: 'root' })
export class MovementItemService {
  private readonly http = inject(HttpGenericService);

  /**
   * Signal-based query of the own orders of a course; must be called in an injection context.
   * It reads every page up to `MAX_PAGES_PER_READ` and answers them as one merged page, because
   * `matchPurchaseOrders` needs all the orders of the period to pair each purchase correctly.
   * @param courseId course to read; undefined skips the call
   * @returns the orders resource, newest first
   */
  ordersResource(
    courseId: () => string | undefined,
  ): ResourceRef<BackendMarketOrdersPage | undefined> {
    return rxResource({
      params: courseId,
      stream: ({ params: id }) =>
        readAllPages(
          page =>
            this.http.get<BackendMarketOrdersPage>('/market/orders', {
              params: { courseId: id, page, size: MARKET_ORDERS_PAGE_SIZE },
              context: new HttpContext().set(SKIP_ERROR_TOAST, true),
            }),
          order => order.orderId,
          first => first.page?.totalPages,
          (first, content) => ({
            ...first,
            content,
            page: first.page && { ...first.page, size: content.length, totalPages: 1 },
          }),
        ),
    });
  }
}
