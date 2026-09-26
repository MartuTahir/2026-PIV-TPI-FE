import { AvailableInventoryItem, CourseInventory } from './inventory.models';

/**
 * Stock rules shared by the service (validation) and the UI (what to show).
 * Owned quantity and equipped slots are the only sources of truth; everything
 * here is derived and never stored.
 */

/** Units of an item currently placed in any equipped slot of the course. */
export function countEquipped(course: CourseInventory, itemId: string): number {
  return course.equippedItems.reduce(
    (total, group) => total + group.slots.filter(slot => slot?.id === itemId).length,
    0,
  );
}

/** Units of an item that can still be equipped: `owned - equipped`, never negative. */
export function getAvailableQuantity(course: CourseInventory, itemId: string): number {
  const owned = course.unlockedItems.find(item => item.id === itemId)?.quantity ?? 0;
  return Math.max(owned - countEquipped(course, itemId), 0);
}

/** Owned items with at least one free unit, in inventory order. */
export function getAvailableItems(course: CourseInventory): AvailableInventoryItem[] {
  return course.unlockedItems
    .map(item => ({ ...item, availableQuantity: getAvailableQuantity(course, item.id) }))
    .filter(item => item.availableQuantity > 0);
}
