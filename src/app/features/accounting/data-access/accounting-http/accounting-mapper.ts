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
  BackendAccountState,
  BackendEquipSummaryItem,
  BackendInventoryItem,
  BackendItemStatus,
} from './backend-accounting.dto';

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

/** Groups the instances of one state, keeping the order Accounting returned them in. */
export function backendItemsToAccountingItems(items: OwnedInstance[]): AccountingItem[] {
  const grouped = new Map<string, AccountingItem>();
  for (const instance of items) {
    const id = groupKey(instance);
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
      scope: scopeOf(instance.applicableChallengeScope),
      quantity: 1,
      ...(instance.maxCharges !== undefined ? { maxCharges: instance.maxCharges } : {}),
      ...(instance.remainingUses !== undefined ? { remainingUses: instance.remainingUses } : {}),
      instanceIds: [instance.itemInstanceId],
      ...(instance.createdDatetime
        ? { instanceCreated: { [instance.itemInstanceId]: instance.createdDatetime } }
        : {}),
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
    lives: account.currentLives,
    maxLives: account.maxLives,
    ...levelFromXp(totalXp ?? 0),
    ...(totalXp === null ? { xpUnavailable: true } : {}),
    unlockedItems: available,
    equippedItems: equipped,
    reservedItems: reserved,
  };
}
