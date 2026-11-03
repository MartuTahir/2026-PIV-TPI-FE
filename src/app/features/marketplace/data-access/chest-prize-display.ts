import { ItemKind } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../core/i18n';
import { auctionItemKind } from './auction-manage-view';
import { ItemType } from './catalog-manage.models';
import { ChestRewardKind, isCoinsPrize } from './chest.models';
import { formatCoinAmount } from './coin-amount.format';

/**
 * What the shared prize display reads: the professor and student prizes and the drawn prize of an
 * order all carry these fields (DEC-031, DEC-035 H6).
 */
export interface ChestPrizeDisplaySource {
  readonly rewardKind?: ChestRewardKind | null;
  readonly itemType?: ItemType | null;
  readonly coinAmount?: number | null;
}

/**
 * UI kit sprite of a chest prize: `coin` for a coins prize, the sprite of its item type otherwise.
 * @param prize the prize to draw
 * @returns the `GenericItemIcon` kind
 */
export function chestPrizeKind(prize: ChestPrizeDisplaySource): ItemKind {
  return isCoinsPrize(prize) ? 'coin' : auctionItemKind(prize.itemType ?? undefined);
}

/**
 * Name of a chest prize in the active language. A coins prize is named by its amount ("150
 * monedas", "1 moneda"), since the backend only sends a Spanish label for it; an item keeps the
 * name copied from its offer. A coins prize without an amount (never sent by tpi-market) falls
 * back to that name instead of showing "0".
 * @param prize the prize to name
 * @param itemName name the backend sent (`name`, or `rewardName` for a drawn prize)
 * @param i18n translation port, read in the active language
 * @returns the text to show
 */
export function chestPrizeLabel(
  prize: ChestPrizeDisplaySource,
  itemName: string,
  i18n: I18nPort,
): string {
  const amount = prize.coinAmount;
  if (!isCoinsPrize(prize) || amount == null) return itemName;
  const key =
    amount === 1
      ? 'marketplace.chests.coinsPrize.nameOne'
      : 'marketplace.chests.coinsPrize.nameMany';
  return i18n.t(key, { amount: formatCoinAmount(i18n, amount) });
}
