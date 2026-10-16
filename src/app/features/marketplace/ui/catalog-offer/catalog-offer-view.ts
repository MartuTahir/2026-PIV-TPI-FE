import { GenericOfferFact, ItemKind, Tone } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import {
  CatalogOfferConfiguration,
  CourseCatalogManageOffer,
  ItemType,
} from '../../data-access/catalog-manage.models';
import { describeItemType } from '../../data-access/offer-effect.text';
import { OfferPublicationState } from '../../data-access/offer-publication';

export const TYPE_TONES: Record<ItemType, Tone> = {
  SHIELD: 'primary',
  BOOST_XP: 'secondary',
  BOOST_COINS: 'gold',
  LIFE: 'danger',
};

export const TYPE_KINDS: Record<ItemType, ItemKind> = {
  SHIELD: 'shield',
  BOOST_XP: 'xp-boost',
  BOOST_COINS: 'coins-boost',
  LIFE: 'heart',
};

/** Everything a catalog offer needs to draw itself, resolved from the manage offer. */
export interface CatalogOfferView<Price extends number | null = number> {
  readonly id: number;
  readonly name: string;
  readonly typeLabel: string;
  readonly effect: string;
  readonly price: Price;
  readonly tone: Tone;
  readonly kind: ItemKind;
  readonly tier: number;
  readonly state: OfferPublicationState;
  readonly statusLabel: string;
  /** Greys the art out: anything that is not on sale. */
  readonly paused: boolean;
  readonly stock: { readonly text: string; readonly urgent: boolean };
  readonly sold: string;
  readonly validity: string | null;
  /** Stock, sold and validity as the kit's offer card takes them. */
  readonly facts: GenericOfferFact[];
}

/**
 * Words of the "coins missing" line: singular for exactly one coin.
 * @param i18n translation port, read in the active language
 * @param lack the coins the student is missing
 * @returns the verb and the unit
 */
export function lackWords(i18n: I18nPort, lack: number): { verb: string; unit: string } {
  const one = lack === 1;
  return {
    verb: i18n.t(`marketplace.shop.${one ? 'lackOne' : 'lackMany'}`),
    unit: i18n.t(`marketplace.shop.${one ? 'coinOne' : 'coinMany'}`),
  };
}

export function clamp(value: number, max: number): number {
  return Math.min(max, Math.max(1, Math.round(value) || 1));
}

/** Sprite tier of an offer: it grows with how strong the item is. */
export function spriteTier(config: CatalogOfferConfiguration): number {
  switch (config.itemType) {
    case 'SHIELD':
      return clamp(config.charges, 4);
    case 'LIFE':
      return clamp(config.livesGranted, 3);
    case 'BOOST_XP':
    case 'BOOST_COINS':
      return config.multiplier <= 1.25 ? 1 : config.multiplier <= 1.75 ? 2 : 3;
  }
}

function stockOf(
  i18n: I18nPort,
  offer: Pick<CourseCatalogManageOffer, 'totalStock' | 'availableStock' | 'unitsSold'>,
): { text: string; urgent: boolean } {
  if (offer.totalStock === undefined) {
    return { text: i18n.t('marketplace.shop.stockUnlimited'), urgent: false };
  }
  const available = offer.availableStock ?? Math.max(0, offer.totalStock - offer.unitsSold);
  return available <= 0
    ? { text: i18n.t('marketplace.shop.soldOut'), urgent: true }
    : {
        text: i18n.t('marketplace.shop.stockAvailableOf', { available, total: offer.totalStock }),
        urgent: false,
      };
}

function validityOf(i18n: I18nPort, days: number | undefined): string | null {
  if (!days) {
    return null;
  }
  return days === 1
    ? i18n.t('marketplace.shop.validityOne')
    : i18n.t('marketplace.shop.validityMany', { days });
}

/**
 * Resolves a manage offer, at the given publication state, into what the catalog draws.
 * @param i18n translation port, read in the active language
 * @param offer the manage offer
 * @param state its publication state
 * @returns the view the catalog draws
 */
export function toCatalogOfferView<Price extends number | null>(
  i18n: I18nPort,
  offer: Omit<CourseCatalogManageOffer, 'coinPrice'> & { readonly coinPrice: Price },
  state: OfferPublicationState,
): CatalogOfferView<Price> {
  const stock = stockOf(i18n, offer);
  const sold = i18n.t('marketplace.shop.sold', { n: offer.unitsSold });
  const validity = validityOf(i18n, offer.itemValidityDays);
  return {
    id: offer.id,
    name: offer.customName,
    typeLabel: describeItemType(i18n, offer.itemType),
    effect: offer.effectSummary ?? '',
    price: offer.coinPrice,
    tone: TYPE_TONES[offer.itemType],
    kind: TYPE_KINDS[offer.itemType],
    tier: spriteTier(offer.configuration),
    state,
    statusLabel: i18n.t(`marketplace.shop.status.${state}`),
    paused: state !== 'ACTIVE',
    stock,
    sold,
    validity,
    facts: [stock, sold, ...(validity ? [validity] : [])],
  };
}
