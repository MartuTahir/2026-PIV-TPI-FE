import { ItemKind } from '@2026-p4-fe/ui';

import { auctionItemKind } from './auction-manage-view';
import { ChestPrizeResponse } from './chest.models';
import { ItemIcon, itemIconOf } from './item-icon';

/** One prize sprite as the professor set it up: the item type, its shape and its colour. */
export interface ChestPrizeIcon {
  readonly key: number;
  readonly name: string;
  readonly kind: ItemKind;
  readonly icon: ItemIcon;
}

/** Sprites a chest card or row shows at most; the rest is a "+N". */
export const CHEST_PRIZE_ICON_LIMIT = 5;

/**
 * Sprites of the first prizes of a chest, in their order, with the icon each offer stored.
 * @param prizes the chest prizes
 * @param limit how many to return
 * @returns the icons to draw and how many prizes were left out
 */
export function chestPrizeIcons(
  prizes: readonly ChestPrizeResponse[],
  limit = CHEST_PRIZE_ICON_LIMIT,
): { readonly icons: readonly ChestPrizeIcon[]; readonly hidden: number } {
  const sorted = [...prizes].sort((a, b) => a.position - b.position);
  return {
    icons: sorted.slice(0, limit).map(prize => ({
      key: prize.prizeId,
      name: prize.name,
      kind: auctionItemKind(prize.itemType),
      icon: itemIconOf(prize.itemType, prize, prize),
    })),
    hidden: Math.max(0, sorted.length - limit),
  };
}
