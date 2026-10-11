import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericCard, GenericIcon, GenericTooltip } from '@2026-p4-fe/ui';

import { AccountingItem } from '../../data-access/accounting.models';
import { I18nPort } from '../../../../core/i18n';

/**
 * Square accounting slot. Renders an item as a library card (icon + tooltip, units and
 * the charges left of a multi-use item) or, when `item` is null, an empty dashed tile.
 * Shared by every inventory view so all of them look exactly the same.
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
  /** Accessible label of an empty slot; a translated default when not set. */
  readonly emptyLabel = input<string>();
  /** Units to show as a badge; hidden when it is 1 or less. */
  readonly quantity = input(1);

  private readonly i18n = inject(I18nPort);

  protected readonly emptyText = computed(() => {
    this.i18n.lang();
    return this.emptyLabel() ?? this.i18n.t('accounting.slot.empty');
  });

  readonly iconPx = computed(() => (this.size() === 'sm' ? 20 : 28));

  readonly showQuantity = computed(() => this.quantity() > 1);

  /** Charges left of a multi-use item, e.g. `1/2`; `null` for single-use items. */
  readonly charges = computed(() => {
    const current = this.item();
    return current && (current.maxCharges ?? 1) > 1 && current.remainingUses !== undefined
      ? `${current.remainingUses}/${current.maxCharges}`
      : null;
  });

  /** Name, description and, for multi-use items, the charges left. */
  readonly tooltipText = computed(() => {
    const current = this.item();
    this.i18n.lang();
    if (!current) return '';
    const parts = [current.description ? `${current.name}: ${current.description}` : current.name];
    const left = this.charges();
    if (left) {
      parts.push(this.i18n.t('accounting.slot.uses', { charges: left }));
    }
    return parts.join(' · ');
  });
}
