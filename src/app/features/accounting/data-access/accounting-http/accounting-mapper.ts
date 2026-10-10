import type { GenericIconName } from '@2026-p4-fe/ui';

import {
  AccountingChallengeType,
  AccountingItem,
  CHALLENGE_TYPE_META,
  CourseAccounting,
  CourseRef,
  MAX_EQUIPPED_ITEMS_PER_CHALLENGE,
} from '../accounting.models';
import { levelFromXp } from '../level-curve';
import { BackendAccountState, BackendInventoryItem } from './backend-accounting.dto';

/** Every course offers every challenge type until Course says otherwise. */
const CHALLENGE_TYPES = Object.keys(CHALLENGE_TYPE_META) as AccountingChallengeType[];

/** Icon drawn for each known Accounting `itemType`; unknown types fall back to a scroll. */
const ITEM_TYPE_ICONS: Readonly<Record<string, GenericIconName>> = {
  SHIELD: 'lock',
  LIFE: 'heart',
  BOOST_XP: 'star',
  BOOST_COINS: 'coin',
  STREAK_FREEZE: 'clock',
  LOOT_CHEST: 'chest',
};

const DEFAULT_ITEM_ICON: GenericIconName = 'scroll';

/**
 * Groups owned item instances into front items, one per `itemType` + `itemName`,
 * with `quantity` equal to the units still owned. Consumed instances are dropped.
 *
 * Every item is `general`: the inventory response carries no challenge scope yet
 * (the table has `applicable_challenge_scope`, but it is not exposed).
 */
export function backendItemsToAccountingItems(items: BackendInventoryItem[]): AccountingItem[] {
  const grouped = new Map<string, AccountingItem>();
  for (const instance of items) {
    if (instance.status === 'CONSUMED') {
      continue;
    }
    const id = `${instance.itemType}:${instance.itemName}`;
    const existing = grouped.get(id);
    if (existing) {
      existing.quantity += 1;
      existing.instanceIds?.push(instance.itemInstanceId);
      continue;
    }
    grouped.set(id, {
      id,
      name: instance.itemName,
      icon: ITEM_TYPE_ICONS[instance.itemType] ?? DEFAULT_ITEM_ICON,
      kind: instance.itemType,
      type: 'general',
      quantity: 1,
      instanceIds: [instance.itemInstanceId],
    });
  }
  return [...grouped.values()];
}

/**
 * Accounting of one course built only from what the services answered: balance and lives
 * from Accounting `/me`, the inventory from `/me/items` and the XP from Roadmap.
 * `totalXp` is `null` when Roadmap did not answer: the course is then marked
 * `xpUnavailable` and its level is not to be shown.
 *
 * Every slot starts free: Accounting knows an instance is `EQUIPPED`, but not for which
 * challenge type or slot.
 */
export function toCourseAccounting(
  course: CourseRef,
  account: BackendAccountState,
  items: BackendInventoryItem[],
  totalXp: number | null,
): CourseAccounting {
  return {
    ...course,
    coins: account.availableBalance,
    lives: account.currentLives,
    maxLives: account.maxLives,
    ...levelFromXp(totalXp ?? 0),
    ...(totalXp === null ? { xpUnavailable: true } : {}),
    challengeTypes: [...CHALLENGE_TYPES],
    equippedItems: CHALLENGE_TYPES.map(challengeType => ({
      challengeType,
      slots: Array.from({ length: MAX_EQUIPPED_ITEMS_PER_CHALLENGE }, () => null),
    })),
    unlockedItems: backendItemsToAccountingItems(items),
  };
}
