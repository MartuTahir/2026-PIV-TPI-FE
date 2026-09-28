import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import {
  AvailableAccountingItem,
  CHALLENGE_TYPE_META,
  EquippedItemsGroup,
  AccountingItem,
  MAX_EQUIPPED_ITEMS_PER_CHALLENGE,
} from '../../data-access/accounting.models';
import { canEquipItem } from '../../data-access/accounting-stock';
import { AccountingItemSlotComponent } from '../accounting-item-slot/accounting-item-slot.component';

/** Item dropped on a specific free slot of the row. */
export interface SlotDrop {
  item: AvailableAccountingItem;
  slotIndex: number;
}

/**
 * One row of equipped items for a challenge type. Always renders exactly
 * `MAX_EQUIPPED_ITEMS_PER_CHALLENGE` slots. Each free slot is its own CDK drop
 * target (not a sortable list), connected to the unlocked items through the
 * parent `cdkDropListGroup`, and only accepts items compatible with the row
 * (see `canEquipItem`). Filled slots show a close button to unequip.
 */
@Component({
  selector: 'app-equipped-items-group',
  imports: [CdkDropList, GenericBadge, AccountingItemSlotComponent],
  templateUrl: './equipped-items-group.component.html',
  styleUrl: './equipped-items-group.component.css',
  host: {
    '[class.locked]': 'locked()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EquippedItemsGroupComponent {
  readonly group = input.required<EquippedItemsGroup>();
  /** Item being dragged anywhere in the course card, or null when idle. */
  readonly draggedItem = input<AvailableAccountingItem | null>(null);

  readonly itemDropped = output<SlotDrop>();
  readonly unequip = output<number>();

  readonly meta = computed(() => CHALLENGE_TYPE_META[this.group().challengeType]);

  /** Always exactly `MAX_EQUIPPED_ITEMS_PER_CHALLENGE` positions. */
  readonly slots = computed<(AccountingItem | null)[]>(() =>
    Array.from(
      { length: MAX_EQUIPPED_ITEMS_PER_CHALLENGE },
      (_, index) => this.group().slots[index] ?? null,
    ),
  );

  readonly isFull = computed(() => this.slots().every(slot => slot !== null));

  /** During a drag, rows that cannot take the dragged item are dimmed. */
  readonly locked = computed(() => {
    const item = this.draggedItem();
    return item !== null && (this.isFull() || !this.accepts(item));
  });

  /**
   * CDK enter predicate of every free slot. CDK only adds the
   * `cdk-drop-list-receiving` highlight to slots where it returns true, so the
   * same rule drives both the allowed drop and the visual feedback.
   */
  readonly canEnter = (drag: CdkDrag<AvailableAccountingItem>): boolean => this.accepts(drag.data);

  /** Free units, compatible type (`canEquipItem`) and not already in this row. */
  private accepts(item: AvailableAccountingItem): boolean {
    return (
      item.availableQuantity > 0 &&
      canEquipItem(item.type, this.group().challengeType) &&
      !this.slots().some(slot => slot?.id === item.id)
    );
  }

  onDropped(event: CdkDragDrop<number, unknown, AvailableAccountingItem>): void {
    if (event.previousContainer === event.container) return;
    this.itemDropped.emit({ item: event.item.data, slotIndex: event.container.data });
  }
}
