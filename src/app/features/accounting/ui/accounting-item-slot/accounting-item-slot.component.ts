import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericCard, GenericIcon, GenericTooltip } from '@2026-p4-fe/ui';

import { AccountingItem } from '../../data-access/accounting.models';

/**
 * Square accounting slot. Renders an item as a library card (icon + tooltip +
 * remaining charges) or, when `item` is null, an empty dashed drop zone. Shared
 * by the equipped and unlocked sections so both look exactly the same.
 *
 * Drop-zone feedback is driven by the parent through inherited CSS custom
 * properties (`--slot-drop-border`, `--slot-drop-bg`), so this component stays
 * unaware of drag & drop. When `removable` is set, a small close button emits
 * `remove` without starting a drag or opening the item tooltip.
 */
@Component({
  selector: 'app-accounting-item-slot',
  imports: [GenericBadge, GenericCard, GenericIcon, GenericTooltip],
  templateUrl: './accounting-item-slot.component.html',
  styleUrl: './accounting-item-slot.component.css',
  host: {
    '[class.size-sm]': "size() === 'sm'",
    '[class.size-md]': "size() === 'md'",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountingItemSlotComponent {
  readonly item = input<AccountingItem | null>(null);
  readonly size = input<'sm' | 'md'>('md');
  readonly emptyLabel = input('Slot vacío');
  /** Shows the close button used to unequip the item. */
  readonly removable = input(false);
  /** Units to show as a badge; hidden when it is 1 or less. */
  readonly quantity = input(1);

  readonly remove = output<void>();

  readonly iconPx = computed(() => (this.size() === 'sm' ? 20 : 28));

  readonly showQuantity = computed(() => this.quantity() > 1);

  /** Name, description and, for multi-use items, the charges left. */
  readonly tooltipText = computed(() => {
    const current = this.item();
    if (!current) return '';
    const parts = [current.description ? `${current.name}: ${current.description}` : current.name];
    if ((current.maxCharges ?? 1) > 1 && current.remainingUses !== undefined) {
      parts.push(`${current.remainingUses}/${current.maxCharges} usos`);
    }
    return parts.join(' · ');
  });

  onRemove(event: MouseEvent): void {
    event.stopPropagation();
    this.remove.emit();
  }
}
