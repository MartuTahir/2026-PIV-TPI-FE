import {
  CdkDrag,
  CdkDragPlaceholder,
  CdkDragPreview,
  CdkDropList,
  CdkDropListGroup,
} from '@angular/cdk/drag-drop';
import { UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GenericBadge,
  GenericCard,
  GenericCoinCounter,
  GenericProgress,
  GenericTitle,
  GenericXpBar,
} from '@2026-p4-fe/ui';

import {
  CHALLENGE_TYPE_META,
  CourseInventory,
  EquipItemRequest,
  EquippedSlotRef,
  InventoryChallengeType,
} from '../../data-access/inventory.models';
import { getAvailableItems } from '../../data-access/inventory-stock';
import {
  EquippedItemsGroupComponent,
  SlotDrop,
} from '../equipped-items-group/equipped-items-group.component';
import { InventoryBackpackComponent } from '../inventory-backpack/inventory-backpack.component';
import { InventoryItemSlotComponent } from '../inventory-item-slot/inventory-item-slot.component';

/**
 * Full-width card with the student's inventory in one course: header with
 * challenge types and course stats, XP bar, and the backpack / equipped /
 * unlocked sections.
 */
@Component({
  selector: 'app-course-inventory-card',
  imports: [
    CdkDrag,
    CdkDragPlaceholder,
    CdkDragPreview,
    CdkDropList,
    CdkDropListGroup,
    UpperCasePipe,
    GenericBadge,
    GenericCard,
    GenericCoinCounter,
    GenericProgress,
    GenericTitle,
    GenericXpBar,
    EquippedItemsGroupComponent,
    InventoryBackpackComponent,
    InventoryItemSlotComponent,
  ],
  templateUrl: './course-inventory-card.component.html',
  styleUrl: './course-inventory-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseInventoryCardComponent {
  readonly course = input.required<CourseInventory>();

  /** Emitted when an unlocked item is dropped on a free equipped slot. */
  readonly equip = output<EquipItemRequest>();
  /** Emitted when the close button of an equipped item is pressed. */
  readonly unequip = output<EquippedSlotRef>();

  readonly challengeMeta = CHALLENGE_TYPE_META;

  /** Whether an unlocked item is currently being dragged. */
  readonly dragging = signal(false);

  readonly titleId = computed(() => `course-inventory-${this.course().courseId}`);

  /** Owned items with free units (`owned - equipped`); items at 0 are not listed. */
  readonly availableItems = computed(() => getAvailableItems(this.course()));

  /** The unlocked list is only a source: nothing can be dropped back into it. */
  readonly rejectDrop = (): boolean => false;

  onItemDropped(challengeType: InventoryChallengeType, drop: SlotDrop): void {
    this.equip.emit({
      courseId: this.course().courseId,
      challengeType,
      slotIndex: drop.slotIndex,
      itemId: drop.item.id,
    });
  }

  onUnequip(challengeType: InventoryChallengeType, slotIndex: number): void {
    this.unequip.emit({ courseId: this.course().courseId, challengeType, slotIndex });
  }
}
