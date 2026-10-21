import { I18nPort } from '../../../../core/i18n';
import {
  MarketplaceOffer,
  isMarketplaceOfferAvailable,
} from '../../data-access/marketplace.models';
import { CatalogOfferView, TYPE_KINDS, TYPE_TONES, clamp } from './catalog-offer-view';
import { formatPublicationExpiry } from '../../data-access/offer-detail.models';
import { describeItemType } from '../../data-access/offer-effect.text';

/** An offer of the student's shop with what its card needs to decide how to be bought. */
export interface ShopOffer {
  readonly offer: MarketplaceOffer;
  readonly view: CatalogOfferView;
  readonly soldOut: boolean;
  /** In stock but not on sale (inactive): same predicate as the shop summary. */
  readonly unavailable: boolean;
  /** Coins the student still needs for it; 0 when affordable or when the balance is unknown. */
  readonly lack: number;
}

function tierOf(offer: MarketplaceOffer): number {
  const config = offer.configuration;
  switch (offer.itemType) {
    case 'SHIELD':
      return clamp(config?.charges ?? 1, 4);
    case 'LIFE':
      return clamp(config?.livesGranted ?? 1, 3);
    case 'BOOST_XP':
    case 'BOOST_COINS': {
      const multiplier = config?.multiplier ?? 1;
      return multiplier <= 1.25 ? 1 : multiplier <= 1.75 ? 2 : 3;
    }
  }
}

function stockOf(
  i18n: I18nPort,
  offer: MarketplaceOffer,
  soldOut: boolean,
): { text: string; urgent: boolean } {
  if (soldOut) {
    return { text: i18n.t('marketplace.shop.soldOut'), urgent: true };
  }
  if (!offer.limitedStock) {
    return { text: i18n.t('marketplace.shop.stockUnlimited'), urgent: false };
  }
  const available = offer.availableStock ?? 0;
  return {
    text:
      offer.totalStock == null
        ? i18n.t('marketplace.shop.stockAvailable', { available })
        : i18n.t('marketplace.shop.stockAvailableOf', { available, total: offer.totalStock }),
    urgent: false,
  };
}

/**
 * Resolves a storefront offer for the shop card. The student's contract carries
 * no sales, so the card shows the stock and, when it has one, the publication expiry. `balance` is the
 * student's coins in the course: `undefined` or `null` when unknown.
 * @param i18n translation port, read in the active language
 * @param offer the storefront offer
 * @param balance the student's coins, when known
 * @returns the offer with the view its card draws
 */
export function toShopOffer(
  i18n: I18nPort,
  offer: MarketplaceOffer,
  balance: number | null | undefined,
): ShopOffer {
  const soldOut = offer.limitedStock && (offer.availableStock ?? 0) <= 0;
  const unavailable = !soldOut && !isMarketplaceOfferAvailable(offer);
  const stock = stockOf(i18n, offer, soldOut);
  const expiry = formatPublicationExpiry(i18n, offer.publicationExpiresAt);
  return {
    offer,
    soldOut,
    unavailable,
    lack: typeof balance === 'number' && !unavailable ? Math.max(0, offer.coinPrice - balance) : 0,
    view: {
      id: offer.id,
      name: offer.name,
      typeLabel: describeItemType(i18n, offer.itemType),
      effect: offer.configuration?.effectSummary ?? '',
      price: offer.coinPrice,
      tone: TYPE_TONES[offer.itemType],
      kind: TYPE_KINDS[offer.itemType],
      tier: tierOf(offer),
      state: 'ACTIVE',
      statusLabel: '',
      paused: false,
      stock,
      sold: '',
      publicationExpiry: expiry,
      facts: [stock, ...(expiry ? [expiry] : [])],
    },
  };
}
