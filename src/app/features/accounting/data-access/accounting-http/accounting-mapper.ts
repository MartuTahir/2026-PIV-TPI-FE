import type { GenericIconName } from '@2026-p4-fe/ui';

import { AccountingItem, CourseAccounting } from '../accounting.models';
import { BackendAccountState, BackendInventoryItem } from './backend-accounting.dto';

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
 * Overlays whatever Accounting returned on top of a course. `null` means that
 * endpoint was not available, so the current values are kept.
 *
 * When the inventory is replaced every slot is freed: Accounting knows an
 * instance is `EQUIPPED`, but not for which challenge type or slot.
 */
export function applyAccountingData(
  course: CourseAccounting,
  account: BackendAccountState | null,
  items: BackendInventoryItem[] | null,
): CourseAccounting {
  const withAccount: CourseAccounting = account
    ? {
        ...course,
        coins: account.availableBalance,
        lives: account.currentLives,
        maxLives: account.maxLives,
      }
    : course;
  if (!items) {
    return withAccount;
  }
  return {
    ...withAccount,
    unlockedItems: backendItemsToAccountingItems(items),
    equippedItems: withAccount.equippedItems.map(group => ({
      ...group,
      slots: group.slots.map(() => null),
    })),
  };
}
