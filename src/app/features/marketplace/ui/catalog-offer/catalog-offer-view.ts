import { GenericOfferFact, ItemKind, Tone } from '@2026-p4-fe/ui';

import {
  CatalogOfferConfiguration,
  CourseCatalogManageOffer,
  ItemType,
} from '../../data-access/catalog-manage.models';
import { OfferPublicationState } from '../../data-access/offer-publication';

/** Singular label of each item type, as the mock names it on the card badge. */
export const TYPE_LABELS: Record<ItemType, string> = {
  SHIELD: 'Escudo',
  BOOST_XP: 'Potenciador de XP',
  BOOST_COINS: 'Potenciador de monedas',
  LIFE: 'Vida extra',
};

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

const STATUS_LABELS: Record<OfferPublicationState, string> = {
  ACTIVE: 'Activa',
  INACTIVE: 'Pausada',
  EXPIRED: 'Vencida',
};

/** Everything a catalog offer needs to draw itself, resolved from the manage offer. */
export interface CatalogOfferView {
  readonly id: number;
  readonly name: string;
  readonly typeLabel: string;
  readonly effect: string;
  readonly price: number;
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

/** Words of the "coins missing" line: singular for exactly one coin. */
export function lackWords(lack: number): { verb: string; unit: string } {
  return lack === 1 ? { verb: 'Te falta', unit: 'moneda' } : { verb: 'Te faltan', unit: 'monedas' };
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

function stockOf(offer: CourseCatalogManageOffer): { text: string; urgent: boolean } {
  if (offer.totalStock === undefined) {
    return { text: 'Stock ilimitado', urgent: false };
  }
  const available = offer.availableStock ?? Math.max(0, offer.totalStock - offer.unitsSold);
  return available <= 0
    ? { text: 'Agotada', urgent: true }
    : { text: `${available} de ${offer.totalStock} disponibles`, urgent: false };
}

function validityOf(days: number | undefined): string | null {
  if (!days) {
    return null;
  }
  return days === 1 ? 'Vence al día' : `Vence a los ${days} días`;
}

/** Resolves a manage offer, at the given publication state, into what the catalog draws. */
export function toCatalogOfferView(
  offer: CourseCatalogManageOffer,
  state: OfferPublicationState,
): CatalogOfferView {
  const stock = stockOf(offer);
  const sold = `${offer.unitsSold} vendidas`;
  const validity = validityOf(offer.itemValidityDays);
  return {
    id: offer.id,
    name: offer.customName,
    typeLabel: TYPE_LABELS[offer.itemType],
    effect: offer.effectSummary ?? '',
    price: offer.coinPrice,
    tone: TYPE_TONES[offer.itemType],
    kind: TYPE_KINDS[offer.itemType],
    tier: spriteTier(offer.configuration),
    state,
    statusLabel: STATUS_LABELS[state],
    paused: state !== 'ACTIVE',
    stock,
    sold,
    validity,
    facts: [stock, sold, ...(validity ? [validity] : [])],
  };
}
