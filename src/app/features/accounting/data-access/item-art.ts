import type { ItemKind, ItemScope as TileScope } from '@2026-p4-fe/ui';

import type { ItemScope } from './accounting.models';

/** Pixel-art sprite of an item, as `generic-item-icon` draws it. */
export interface ItemArt {
  kind: ItemKind;
  /** Strength tier; the kit clamps it to what the kind supports. */
  tier: number;
}

/** Sprite of each known Accounting `itemType`. */
const ITEM_TYPE_KINDS: Readonly<Record<string, ItemKind>> = {
  SHIELD: 'shield',
  LIFE: 'heart',
  BOOST_XP: 'xp-boost',
  BOOST_COINS: 'coins-boost',
  STREAK_FREEZE: 'fire',
  LOOT_CHEST: 'chest',
};

/** Sprite of an item whose type this screen does not know yet. */
const DEFAULT_KIND: ItemKind = 'chest';

/**
 * Sprite of an Accounting item. A shield grows with the charges it was created with, as in the
 * Mercado; the inventory does not say how strong the other items are, so they use the first tier.
 * @param itemType Accounting `itemType`, e.g. `SHIELD`
 * @param maxCharges uses each unit was created with
 * @returns the sprite to draw
 */
export function itemArt(itemType: string | undefined, maxCharges?: number): ItemArt {
  const kind = (itemType === undefined ? undefined : ITEM_TYPE_KINDS[itemType]) ?? DEFAULT_KIND;
  return { kind, tier: kind === 'shield' ? (maxCharges ?? 1) : 1 };
}

/** Colour marker of an item tile, by scope; exercises-only items (`NO_EXAMS`) share the gold of the general
 * items so the backpack shows one colour for both, and the unknown scope takes it too. */
const TILE_SCOPES: Readonly<Record<ItemScope, TileScope>> = {
  ALL: 'general',
  PRACTICAL_ONLY: 'practice',
  THEORETICAL_ONLY: 'theory',
  NO_EXAMS: 'general',
  OTHER: 'general',
};

/**
 * Marker colour `generic-item-tile` paints for a scope.
 * @param scope scope of the item
 * @returns the kit scope of the marker
 */
export function tileScope(scope: ItemScope): TileScope {
  return TILE_SCOPES[scope];
}
