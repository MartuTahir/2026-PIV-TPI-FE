import { ItemKind, Tone } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { CourseCatalogManageOffer, ItemType } from '../../data-access/catalog-manage.models';
import type { ItemIconColor } from '../../data-access/item-icon';
import { describeItemType } from '../../data-access/offer-effect.text';
import { OfferPublicationState } from '../../data-access/offer-publication';

export const TYPE_TONES: Record<ItemType, Tone> = {
  SHIELD: 'primary',
  BOOST_XP: 'secondary',
  BOOST_COINS: 'gold',
  LIFE: 'danger',
  AI_CREDITS: 'success',
};

export const TYPE_KINDS: Record<ItemType, ItemKind> = {
  SHIELD: 'shield',
  BOOST_XP: 'xp-boost',
  BOOST_COINS: 'coins-boost',
  LIFE: 'heart',
  AI_CREDITS: 'ai-token',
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
  /** Icon shape the professor picked, as the kit's `tier`. */
  readonly tier: number;
  /** Icon colour the professor picked. */
  readonly variant: ItemIconColor;
  readonly state: OfferPublicationState;
  readonly statusLabel: string;
  /** Greys the art out: anything that is not on sale. */
  readonly paused: boolean;
  readonly stock: { readonly text: string; readonly urgent: boolean };
  readonly sold: string;
  /** Publication expiry line ("Disponible hasta ..."): the shop card sets it, the management catalog leaves it null. */
  readonly publicationExpiry: string | null;
  /**
   * An AI credits offer that is paused because its LLM quota was never reserved: it needs
   * "Terminar de publicar", not the plain activation (which the backend would refuse).
   */
  readonly awaitingPool?: boolean;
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

/**
 * The stock line of an AI credits offer, from the packages its LLM quota still holds.
 * @param i18n translation port, read in the active language
 * @param packages packages left; `undefined` or `null` when LLM could not be asked
 * @returns "Quedan N paquetes", "Agotado" at zero, or "Disponible" when unknown
 */
export function aiCreditsStock(
  i18n: I18nPort,
  packages: number | null | undefined,
): { text: string; urgent: boolean } {
  if (packages === undefined || packages === null) {
    return { text: i18n.t('marketplace.shop.available'), urgent: false };
  }
  if (packages <= 0) {
    return { text: i18n.t('marketplace.shop.aiCreditsSoldOut'), urgent: true };
  }
  return {
    text: i18n.t(
      packages === 1
        ? 'marketplace.shop.aiCreditsPackageLeftOne'
        : 'marketplace.shop.aiCreditsPackagesLeft',
      { n: packages },
    ),
    urgent: false,
  };
}

function stockOf(
  i18n: I18nPort,
  offer: Pick<
    CourseCatalogManageOffer,
    'itemType' | 'totalStock' | 'availableStock' | 'unitsSold' | 'packagesAvailable'
  >,
): { text: string; urgent: boolean } {
  // An AI credits offer has unlimited stock in Mercado: what it can sell is what LLM still has in
  // its quota, and the card tells that (unknown while LLM did not answer).
  if (offer.itemType === 'AI_CREDITS') {
    return aiCreditsStock(i18n, offer.packagesAvailable);
  }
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
  const sold = i18n.t(`marketplace.shop.${offer.unitsSold === 1 ? 'soldOne' : 'soldMany'}`, {
    n: offer.unitsSold,
  });
  // `null` is "no quota linked yet"; an absent field is a backend that does not say, never this.
  const awaitingPool =
    offer.itemType === 'AI_CREDITS' && state === 'INACTIVE' && offer.capacityPoolId === null;
  return {
    id: offer.id,
    name: offer.customName,
    typeLabel: describeItemType(i18n, offer.itemType),
    effect: offer.effectSummary ?? '',
    price: offer.coinPrice,
    tone: TYPE_TONES[offer.itemType],
    kind: TYPE_KINDS[offer.itemType],
    tier: offer.icon.shape,
    variant: offer.icon.variant,
    state,
    statusLabel: i18n.t(
      awaitingPool ? 'marketplace.shop.status.AWAITING_POOL' : `marketplace.shop.status.${state}`,
    ),
    paused: state !== 'ACTIVE',
    stock,
    sold,
    publicationExpiry: null,
    awaitingPool,
  };
}
