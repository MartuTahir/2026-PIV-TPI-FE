import { Injectable, resource } from '@angular/core';

import { canEquipItem, getAvailableQuantity } from './accounting-stock';
import { USER_ACCOUNTING_MOCK } from './accounting.mock';
import {
  CourseAccounting,
  EquipItemRequest,
  EquippedSlotRef,
  AccountingItem,
  UserAccounting,
} from './accounting.models';

/**
 * Data-access service for the Accounting feature.
 *
 * The accounting endpoints are not published yet, so `userAccounting` is served
 * from a local mock through a signal-based `resource`. Once the backend exists,
 * replace it with an `HttpGenericService.resource<ApiResponse<UserAccounting>>(...)`
 * query: consumers only read `value()`, `isLoading()`, `error()` and `reload()`,
 * so no component has to change.
 */
@Injectable({ providedIn: 'root' })
export class AccountingService {
  /** Accounting of the current user across all of their courses. */
  readonly userAccounting = resource<UserAccounting, unknown>({
    loader: () => Promise.resolve(structuredClone(USER_ACCOUNTING_MOCK)),
  });

  /**
   * Equips one unit of an owned item into a free slot (local state only for now).
   * The owned `quantity` is never modified: available units are derived from the
   * equipped slots. The request is ignored, leaving the state unchanged, when the
   * slot is not free, no unit is available, the item is already equipped for
   * that challenge type, or its type is not compatible with it (`canEquipItem`).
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
      const compatible = !!item && canEquipItem(item.type, request.challengeType);
      return slots[request.slotIndex] === null && item && hasStock && !alreadyInRow && compatible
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
      course: CourseAccounting,
      slots: (AccountingItem | null)[],
    ) => AccountingItem | null | undefined,
  ): boolean {
    const accounting = this.userAccounting.value();
    const course = accounting?.courses.find(c => c.courseId === ref.courseId);
    const group = course?.equippedItems.find(g => g.challengeType === ref.challengeType);
    if (!accounting || !course || !group || !(ref.slotIndex in group.slots)) {
      return false;
    }

    const next = resolve(course, group.slots);
    if (next === undefined) {
      return false;
    }

    const updatedCourse: CourseAccounting = {
      ...course,
      equippedItems: course.equippedItems.map(g =>
        g === group ? { ...g, slots: g.slots.map((s, i) => (i === ref.slotIndex ? next : s)) } : g,
      ),
    };
    this.userAccounting.set({
      ...accounting,
      courses: accounting.courses.map(c => (c === course ? updatedCourse : c)),
    });
    return true;
  }
}
