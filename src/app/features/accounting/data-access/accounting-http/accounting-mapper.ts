import type { GenericIconName } from '@2026-p4-fe/ui';

import {
  AccountingItem,
  CourseAccounting,
  CourseRef,
  EquipSummary,
  ITEM_SCOPE_SECTIONS,
  ItemScope,
  PendingPurchase,
} from '../accounting.models';
import { levelFromXp } from '../level-curve';
import {
  BackendAccountState,
  BackendActiveCoinHolds,
  BackendEquipSummary,
  BackendEquipSummaryItem,
  BackendInventoryItem,
  BackendItemStatus,
} from './backend-accounting.dto';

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

/** Scopes Accounting may send; `OTHER` is only this screen's name for the rest. */
const KNOWN_SCOPES: ReadonlySet<string> = new Set(
  ITEM_SCOPE_SECTIONS.map(section => section.scope).filter(scope => scope !== 'OTHER'),
);

/**
 * Scope of an item: a null one means any challenge, as Accounting reads it, and a value
 * this screen does not know is kept as `OTHER` so the item is still shown and counted.
 */
function scopeOf(raw: string | null | undefined): ItemScope {
  if (raw === null || raw === undefined) {
    return 'ALL';
  }
  return KNOWN_SCOPES.has(raw) ? (raw as ItemScope) : 'OTHER';
}

/** Owned items of a course split by state. Consumed instances are left out. */
export interface ItemsByStatus {
  available: AccountingItem[];
  equipped: AccountingItem[];
  reserved: AccountingItem[];
}

/**
 * Units count as the same item when they come from the same catalog item and have the
 * same charges left: two shields with 2 and 1 uses left are shown apart.
 */
function groupKey(instance: BackendEquipSummaryItem): string {
  const catalog = instance.catalogItemId ?? `${instance.itemType}:${instance.itemName}`;
  return `${catalog}:${instance.remainingUses ?? ''}`;
}

/** Groups the instances of one state, keeping the order Accounting returned them in. */
export function backendItemsToAccountingItems(items: BackendEquipSummaryItem[]): AccountingItem[] {
  const grouped = new Map<string, AccountingItem>();
  for (const instance of items) {
    const id = groupKey(instance);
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
      ...(instance.itemEffect ? { effect: instance.itemEffect } : {}),
      scope: scopeOf(instance.applicableChallengeScope),
      quantity: 1,
      ...(instance.maxCharges !== undefined ? { maxCharges: instance.maxCharges } : {}),
      ...(instance.remainingUses !== undefined ? { remainingUses: instance.remainingUses } : {}),
      instanceIds: [instance.itemInstanceId],
    });
  }
  return [...grouped.values()];
}

/** Splits the inventory by state; `CONSUMED` instances belong to the history, not here. */
export function itemsByStatus(items: BackendEquipSummaryItem[]): ItemsByStatus {
  const of = (status: BackendItemStatus): AccountingItem[] =>
    backendItemsToAccountingItems(items.filter(item => item.status === status));
  return { available: of('AVAILABLE'), equipped: of('EQUIPPED'), reserved: of('RESERVED') };
}

/**
 * Accounting of one course built only from what the services answered: balance and lives
 * from Accounting `/me`, the inventory from `/me/items` and the XP from Roadmap.
 * `totalXp` is `null` when Roadmap did not answer: the course is then marked
 * `xpUnavailable` and its level is not to be shown.
 */
export function toCourseAccounting(
  course: CourseRef,
  account: BackendAccountState,
  items: BackendInventoryItem[],
  totalXp: number | null,
): CourseAccounting {
  const { available, equipped, reserved } = itemsByStatus(items);
  return {
    ...course,
    coins: account.availableBalance,
    lives: account.currentLives,
    maxLives: account.maxLives,
    ...levelFromXp(totalXp ?? 0),
    ...(totalXp === null ? { xpUnavailable: true } : {}),
    unlockedItems: available,
    equippedItems: equipped,
    reservedItems: reserved,
  };
}

/** Equipment summary of the student: lives at stake and the equipped and reserved items. */
export function toEquipSummary(summary: BackendEquipSummary): EquipSummary {
  const { equipped, reserved } = itemsByStatus(summary.items);
  return {
    currentLives: summary.currentLives,
    reservedLives: summary.reservedLives,
    equipped,
    reserved,
  };
}

/** Purchases in progress, soonest expiration first, from the student's PENDING coin holds. */
export function toPendingPurchases(response: BackendActiveCoinHolds): PendingPurchase[] {
  return response.activeHolds
    .map(hold => ({
      holdId: hold.holdId,
      kind: hold.orderType,
      amount: hold.amount,
      expiresAt: new Date(hold.expiresAt),
    }))
    .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime());
}
