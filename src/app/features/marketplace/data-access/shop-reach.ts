import { MarketplaceOffer, isMarketplaceOfferAvailable } from './marketplace.models';

/**
 * What a student's balance reaches in one course market, as the course picker
 * says it: `pending` while the data loads, `unavailable` when it could not be
 * read, `empty` when nothing is on sale.
 */
export type ShopReach =
  | { kind: 'pending' }
  | { kind: 'unavailable' }
  | { kind: 'empty' }
  | { kind: 'affordable'; affordable: number; total: number }
  | { kind: 'cheapest'; price: number };

/**
 * Reach of `balance` over the active, in-stock offers of a catalog. `undefined`
 * stands for "still loading" and `null` for "failed" in both arguments; an
 * empty vitrina is known whatever the balance is.
 */
export function shopReach(
  offers: readonly MarketplaceOffer[] | null | undefined,
  balance: number | null | undefined,
): ShopReach {
  if (offers === null) {
    return { kind: 'unavailable' };
  }
  if (offers === undefined) {
    return { kind: 'pending' };
  }
  const available = offers.filter(isMarketplaceOfferAvailable);
  if (available.length === 0) {
    return { kind: 'empty' };
  }
  if (balance === null) {
    return { kind: 'unavailable' };
  }
  if (balance === undefined) {
    return { kind: 'pending' };
  }
  const affordable = available.filter(offer => offer.coinPrice <= balance).length;
  return affordable > 0
    ? { kind: 'affordable', affordable, total: available.length }
    : { kind: 'cheapest', price: Math.min(...available.map(offer => offer.coinPrice)) };
}
