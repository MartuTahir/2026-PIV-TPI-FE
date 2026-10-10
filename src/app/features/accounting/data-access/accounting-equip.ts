import { canEquipItem, getAvailableQuantity } from './accounting-stock';
import {
  AccountingItem,
  CourseAccounting,
  EquipItemRequest,
  EquippedSlotRef,
} from './accounting.models';

/**
 * Course with one unit of an owned item equipped into a free slot (local state only for
 * now). The owned `quantity` is never modified: available units are derived from the
 * equipped slots. `undefined`, leaving the course unchanged, when the slot is not free,
 * no unit is available, the item is already equipped for that challenge type, or its
 * type is not compatible with it (`canEquipItem`).
 *
 * TODO: call the Accounting equip endpoint once it exists and reconcile
 * the local state with its response.
 */
export function equipInCourse(
  course: CourseAccounting,
  request: EquipItemRequest,
): CourseAccounting | undefined {
  return updateSlot(course, request, slots => {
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
 * Course with an equipped slot freed, which returns that unit to the available stock;
 * `undefined` when the slot was already free.
 *
 * TODO: call the Accounting unequip endpoint once it exists.
 */
export function unequipInCourse(
  course: CourseAccounting,
  ref: EquippedSlotRef,
): CourseAccounting | undefined {
  return updateSlot(course, ref, slots => (slots[ref.slotIndex] ? null : undefined));
}

/**
 * Replaces one slot with the value returned by `resolve`; `undefined` means the change is
 * not allowed (or the slot does not exist) and nothing is written.
 */
function updateSlot(
  course: CourseAccounting,
  ref: EquippedSlotRef,
  resolve: (slots: (AccountingItem | null)[]) => AccountingItem | null | undefined,
): CourseAccounting | undefined {
  const group = course.equippedItems.find(g => g.challengeType === ref.challengeType);
  if (course.courseId !== ref.courseId || !group || !(ref.slotIndex in group.slots)) {
    return undefined;
  }
  const next = resolve(group.slots);
  if (next === undefined) {
    return undefined;
  }
  return {
    ...course,
    equippedItems: course.equippedItems.map(g =>
      g === group ? { ...g, slots: g.slots.map((s, i) => (i === ref.slotIndex ? next : s)) } : g,
    ),
  };
}
