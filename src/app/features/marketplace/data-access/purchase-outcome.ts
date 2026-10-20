import { I18nPort } from '../../../core/i18n';
import { OrderStatusEvent } from './order-status.models';
import { translateOrderStatus } from './order-status.text';

/**
 * How a purchase ended (the storefront toasts only `success`; the rest stays in its tracking bar):
 * - `success`: the item is in the inventory;
 * - `warning`: the coins were charged but the item was not credited;
 * - `failure`: the order was rejected, cancelled or expired and nothing was charged.
 */
export type PurchaseOutcomeKind = 'success' | 'warning' | 'failure';

/** Student-facing result of a finished order, ready to render. */
export interface PurchaseOutcome {
  readonly kind: PurchaseOutcomeKind;
  readonly title: string;
  readonly detail: string;
}

/**
 * Result of the order of `offerName` once it reached a final status.
 * @param i18n translation port, read in the active language
 * @param event the final order status event
 * @param offerName name of the purchased offer
 * @returns the outcome the storefront announces
 */
export function describePurchaseOutcome(
  i18n: I18nPort,
  event: OrderStatusEvent,
  offerName: string,
): PurchaseOutcome {
  if (event.status === 'CONFIRMED') {
    return {
      kind: 'success',
      title: i18n.t('marketplace.shop.purchaseSuccessTitle'),
      detail: i18n.t('marketplace.shop.purchaseSuccessDetail', { name: offerName }),
    };
  }
  const view = translateOrderStatus(i18n, event);
  return {
    kind: event.status === 'SETTLED_UNCREDITED' ? 'warning' : 'failure',
    title: view?.title ?? '',
    detail: view?.detail ?? '',
  };
}
