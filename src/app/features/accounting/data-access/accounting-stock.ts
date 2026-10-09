import {
  AccountingChallengeType,
  AccountingItemType,
  AvailableAccountingItem,
  CourseAccounting,
} from './accounting.models';

/**
 * Stock rules shared by the service (validation) and the UI (what to show).
 * Owned quantity and equipped slots are the only sources of truth; everything
 * here is derived and never stored.
 */

/** Units of an item currently placed in any equipped slot of the course. */
export function countEquipped(course: CourseAccounting, itemId: string): number {
  return course.equippedItems.reduce(
    (total, group) => total + group.slots.filter(slot => slot?.id === itemId).length,
    0,
  );
}

/** How many equipped slots the course has in total and how many of them hold an item. */
export function countSlots(course: CourseAccounting): { total: number; equipped: number } {
  let total = 0;
  let equipped = 0;
  for (const group of course.equippedItems) {
    total += group.slots.length;
    equipped += group.slots.filter(slot => slot !== null).length;
  }
  return { total, equipped };
}

/** Units of an item that can still be equipped: `owned - equipped`, never negative. */
export function getAvailableQuantity(course: CourseAccounting, itemId: string): number {
  const owned = course.unlockedItems.find(item => item.id === itemId)?.quantity ?? 0;
  return Math.max(owned - countEquipped(course, itemId), 0);
}

/** Owned items with at least one free unit, in accounting order. */
export function getAvailableItems(course: CourseAccounting): AvailableAccountingItem[] {
  return course.unlockedItems
    .map(item => ({ ...item, availableQuantity: getAvailableQuantity(course, item.id) }))
    .filter(item => item.availableQuantity > 0);
}

/**
 * Single compatibility rule for equipping: `general` items fit every challenge
 * type, any other item only fits its own. Used by the drop predicate (which
 * also drives the drop highlight) and by the service before writing.
 */
export function canEquipItem(
  itemType: AccountingItemType,
  challengeType: AccountingChallengeType,
): boolean {
  return itemType === 'general' || itemType === challengeType;
}

/** Available items split by item type, keeping accounting order inside each group. */
export function groupAvailableItemsByType(
  course: CourseAccounting,
): Record<AccountingItemType, AvailableAccountingItem[]> {
  const groups: Record<AccountingItemType, AvailableAccountingItem[]> = {
    general: [],
    practical: [],
    theoretical: [],
    llm: [],
  };
  for (const item of getAvailableItems(course)) {
    groups[item.type].push(item);
  }
  return groups;
}
