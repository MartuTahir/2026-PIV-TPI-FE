import {
  AccountingItem,
  CourseAccounting,
  CourseRef,
  ITEM_SCOPE_SECTIONS,
  ItemScope,
} from '../accounting.models';
import { itemArt } from '../item-art';
import { levelFromXp } from '../level-curve';
import {
  BACKEND_EQUIPMENT_ROWS,
  BackendAccountState,
  BackendEquipSummaryItem,
  BackendEquipmentRow,
  BackendInventoryItem,
  BackendItemStatus,
} from './backend-accounting.dto';

/** Scopes Accounting stores, a closed set. */
const KNOWN_SCOPES: ReadonlySet<string> = new Set(
  ITEM_SCOPE_SECTIONS.map(section => section.scope),
);

/**
 * Scope of an item: a null one means any challenge, as Accounting reads it.
 * @returns the scope, or `null` for a value outside the closed set
 */
function scopeOf(raw: string | null | undefined): ItemScope | null {
  if (raw === null || raw === undefined) {
    return 'ALL';
  }
  return KNOWN_SCOPES.has(raw) ? (raw as ItemScope) : null;
}

/** Rows Accounting stores, a closed set. */
const KNOWN_ROWS: ReadonlySet<string> = new Set(BACKEND_EQUIPMENT_ROWS);

/**
 * Row of an equipped unit. The row comes from the wire: one this screen does not know (an older
 * or newer Accounting) is dropped, so the unit is not drawn instead of breaking the backpack.
 */
function rowOf(raw: string | null | undefined): BackendEquipmentRow | null {
  return raw && KNOWN_ROWS.has(raw) ? (raw as BackendEquipmentRow) : null;
}

/**
 * Scopes outside the closed set that some instance carries; their items are left out of the
 * course, so the caller can report them.
 * @param items instances Accounting returned
 * @returns each unexpected scope once, in the order they appear
 */
export function unknownScopes(items: readonly BackendEquipSummaryItem[]): string[] {
  const unknown = items
    .map((item): string | null | undefined => item.applicableChallengeScope)
    .filter((raw): raw is string => typeof raw === 'string' && scopeOf(raw) === null);
  return [...new Set(unknown)];
}

/** Owned items of a course split by state. Consumed instances are left out. */
export interface ItemsByStatus {
  available: AccountingItem[];
  equipped: AccountingItem[];
  reserved: AccountingItem[];
}

/** An owned instance; only the inventory (`/me/items`) says when it was bought. */
type OwnedInstance = BackendEquipSummaryItem &
  Partial<Pick<BackendInventoryItem, 'createdDatetime'>>;

/**
 * Units count as the same item when they come from the same catalog item and have the
 * same charges left: two shields with 2 and 1 uses left are shown apart. Two units the professor
 * drew differently in Mercado (another shape or colour, tpi-accounting#390) are shown apart too;
 * a unit without a chosen icon keeps the key it had before, so nothing keyed by it changes.
 */
function groupKey(instance: BackendEquipSummaryItem): string {
  const catalog = instance.catalogItemId ?? `${instance.itemType}:${instance.itemName}`;
  const key = `${catalog}:${instance.remainingUses ?? ''}`;
  const { iconShape, iconVariant } = instance;
  return iconShape == null && iconVariant == null
    ? key
    : `${key}:${iconShape ?? ''}:${iconVariant ?? ''}`;
}

/**
 * Groups the instances of one state, keeping the order Accounting returned them in. An instance
 * with a scope outside the closed set is left out (see `unknownScopes`).
 */
export function backendItemsToAccountingItems(items: OwnedInstance[]): AccountingItem[] {
  const grouped = new Map<string, AccountingItem>();
  for (const instance of items) {
    const scope = scopeOf(instance.applicableChallengeScope);
    if (scope === null) continue;
    const id = groupKey(instance);
    const row = rowOf(instance.equippedRow);
    const existing = grouped.get(id);
    if (existing) {
      existing.quantity += 1;
      existing.instanceIds?.push(instance.itemInstanceId);
      if (instance.createdDatetime) {
        existing.instanceCreated = {
          ...existing.instanceCreated,
          [instance.itemInstanceId]: instance.createdDatetime,
        };
      }
      if (row) {
        existing.instanceRows = { ...existing.instanceRows, [instance.itemInstanceId]: row };
      }
      continue;
    }
    grouped.set(id, {
      id,
      name: instance.itemName,
      art: itemArt(instance.itemType, instance.maxCharges, {
        shape: instance.iconShape,
        variant: instance.iconVariant,
      }),
      kind: instance.itemType,
      ...(instance.itemEffect ? { effect: instance.itemEffect } : {}),
      scope,
      quantity: 1,
      ...(instance.maxCharges !== undefined ? { maxCharges: instance.maxCharges } : {}),
      ...(instance.remainingUses !== undefined ? { remainingUses: instance.remainingUses } : {}),
      instanceIds: [instance.itemInstanceId],
      ...(instance.createdDatetime
        ? { instanceCreated: { [instance.itemInstanceId]: instance.createdDatetime } }
        : {}),
      ...(row ? { instanceRows: { [instance.itemInstanceId]: row } } : {}),
    });
  }
  return [...grouped.values()];
}

/** Splits the inventory by state; `CONSUMED` instances belong to the history, not here. */
export function itemsByStatus(items: OwnedInstance[]): ItemsByStatus {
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
    reservedCoins: account.reservedBalance,
    lives: account.currentLives,
    maxLives: account.maxLives,
    ...levelFromXp(totalXp ?? 0),
    ...(totalXp === null ? { xpUnavailable: true } : {}),
    unlockedItems: available,
    equippedItems: equipped,
    reservedItems: reserved,
  };
}
