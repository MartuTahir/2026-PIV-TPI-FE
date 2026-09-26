import { Injectable, resource } from '@angular/core';

import { getAvailableQuantity } from './inventory-stock';
import { USER_INVENTORY_MOCK } from './inventory.mock';
import {
  CourseInventory,
  EquipItemRequest,
  EquippedSlotRef,
  InventoryItem,
  UserInventory,
} from './inventory.models';

/**
 * Data-access service for the Bank (Accounting) feature.
 *
 * The inventory endpoints are not published yet, so `userInventory` is served
 * from a local mock through a signal-based `resource`. Once the backend exists,
 * replace it with an `HttpGenericService.resource<ApiResponse<UserInventory>>(...)`
 * query: consumers only read `value()`, `isLoading()`, `error()` and `reload()`,
 * so no component has to change.
 */
@Injectable({ providedIn: 'root' })
export class BankService {
  /** Inventory of the current user across all of their courses. */
  readonly userInventory = resource<UserInventory, unknown>({
    loader: () => Promise.resolve(structuredClone(USER_INVENTORY_MOCK)),
  });

  /**
   * Equips one unit of an owned item into a free slot (local state only for now).
   * The owned `quantity` is never modified: available units are derived from the
   * equipped slots. The request is ignored, leaving the state unchanged, when the
   * slot is not free, no unit is available, or the item is already equipped for
   * that challenge type.
   *
   * TODO: call the Accounting equip endpoint once it exists and reconcile
   * the local state with its response.
   *
   * @returns whether the item was equipped.
   */
  equipItem(request: EquipItemRequest): boolean {
    return this.updateSlot(request, (course, slots) => {
      const item = course.unlockedItems.find(i => i.id === request.itemId);
      const hasStock = getAvailableQuantity(course, request.itemId) > 0;
      const alreadyInRow = slots.some(slot => slot?.id === request.itemId);
      return slots[request.slotIndex] === null && item && hasStock && !alreadyInRow
        ? item
        : undefined;
    });
  }

  /**
   * Frees an equipped slot, which returns that unit to the available stock.
   *
   * TODO: call the Accounting unequip endpoint once it exists.
   *
   * @returns whether a slot was freed.
   */
  unequipItem(ref: EquippedSlotRef): boolean {
    return this.updateSlot(ref, (_course, slots) => (slots[ref.slotIndex] ? null : undefined));
  }

  /**
   * Replaces one slot with the value returned by `resolve`; `undefined` means
   * the change is not allowed and nothing is written.
   */
  private updateSlot(
    ref: EquippedSlotRef,
    resolve: (
      course: CourseInventory,
      slots: (InventoryItem | null)[],
    ) => InventoryItem | null | undefined,
  ): boolean {
    const inventory = this.userInventory.value();
    const course = inventory?.courses.find(c => c.courseId === ref.courseId);
    const group = course?.equippedItems.find(g => g.challengeType === ref.challengeType);
    if (!inventory || !course || !group || !(ref.slotIndex in group.slots)) {
      return false;
    }

    const next = resolve(course, group.slots);
    if (next === undefined) {
      return false;
    }

    const updatedCourse: CourseInventory = {
      ...course,
      equippedItems: course.equippedItems.map(g =>
        g === group ? { ...g, slots: g.slots.map((s, i) => (i === ref.slotIndex ? next : s)) } : g,
      ),
    };
    this.userInventory.set({
      ...inventory,
      courses: inventory.courses.map(c => (c === course ? updatedCourse : c)),
    });
    return true;
  }
}
