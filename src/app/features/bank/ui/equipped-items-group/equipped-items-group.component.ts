import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import {
  AvailableInventoryItem,
  CHALLENGE_TYPE_META,
  EquippedItemsGroup,
  InventoryItem,
  MAX_EQUIPPED_ITEMS_PER_CHALLENGE,
} from '../../data-access/inventory.models';
import { InventoryItemSlotComponent } from '../inventory-item-slot/inventory-item-slot.component';

/** Item dropped on a specific free slot of the row. */
export interface SlotDrop {
  item: AvailableInventoryItem;
  slotIndex: number;
}

/**
 * One row of equipped items for a challenge type. Always renders exactly
 * `MAX_EQUIPPED_ITEMS_PER_CHALLENGE` slots. Each free slot is its own CDK drop
 * target (not a sortable list), connected to the unlocked items through the
 * parent `cdkDropListGroup`. Filled slots show a close button to unequip.
 */
@Component({
  selector: 'app-equipped-items-group',
  imports: [CdkDropList, GenericBadge, InventoryItemSlotComponent],
  templateUrl: './equipped-items-group.component.html',
  styleUrl: './equipped-items-group.component.css',
  host: {
    '[class.locked]': 'dragActive() && isFull()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EquippedItemsGroupComponent {
  readonly group = input.required<EquippedItemsGroup>();
  /** Whether an item is being dragged anywhere in the course card. */
  readonly dragActive = input(false);

  readonly itemDropped = output<SlotDrop>();
  readonly unequip = output<number>();

  readonly meta = computed(() => CHALLENGE_TYPE_META[this.group().challengeType]);

  /** Always exactly `MAX_EQUIPPED_ITEMS_PER_CHALLENGE` positions. */
  readonly slots = computed<(InventoryItem | null)[]>(() =>
    Array.from(
      { length: MAX_EQUIPPED_ITEMS_PER_CHALLENGE },
      (_, index) => this.group().slots[index] ?? null,
    ),
  );

  readonly isFull = computed(() => this.slots().every(slot => slot !== null));

  /** A free slot accepts the item if it has free units and is not already in this row. */
  readonly canEnter = (drag: CdkDrag<AvailableInventoryItem>): boolean =>
    drag.data.availableQuantity > 0 && !this.slots().some(slot => slot?.id === drag.data.id);

  onDropped(event: CdkDragDrop<number, unknown, AvailableInventoryItem>): void {
    if (event.previousContainer === event.container) return;
    this.itemDropped.emit({ item: event.item.data, slotIndex: event.container.data });
  }
}
