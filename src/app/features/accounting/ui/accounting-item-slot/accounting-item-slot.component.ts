import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericItemIcon, GenericItemTile } from '@2026-p4-fe/ui';

import { AccountingItem } from '../../data-access/accounting.models';
import { tileScope } from '../../data-access/item-art';
import { I18nPort } from '../../../../core/i18n';

/**
 * One item of the inventory: the kit item tile with the pixel-art sprite of the item, its scope
 * marker and the units. The charges left of a multi-use item go in its accessible name, not on
 * the tile, so they are not read as units. Pressing it picks the item so the view can explain it.
 * Shared by every inventory view so all of them look the same.
 */
@Component({
  selector: 'app-accounting-item-slot',
  imports: [GenericItemIcon, GenericItemTile],
  templateUrl: './accounting-item-slot.component.html',
  styleUrl: './accounting-item-slot.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountingItemSlotComponent {
  readonly item = input.required<AccountingItem>();
  /** Units on the tile; the kit hides the badge when it is 1. */
  readonly quantity = input(1);
  /** Marks the tile as the item the view is explaining. */
  readonly selected = input(false);
  /** A spare unit: its art greys out, while the tile and its focus ring keep their contrast. */
  readonly spare = input(false);

  /** Emitted when the tile is pressed. */
  readonly picked = output<void>();

  private readonly i18n = inject(I18nPort);

  protected readonly scope = computed(() => tileScope(this.item().scope));

  protected readonly unitsLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('accounting.slot.units');
  });

  /** Charges left of a multi-use item, e.g. `1/2`; `null` for single-use items. */
  readonly charges = computed(() => {
    const current = this.item();
    return (current.maxCharges ?? 1) > 1 && current.remainingUses !== undefined
      ? `${current.remainingUses}/${current.maxCharges}`
      : null;
  });

  /** Name, description and, for multi-use items, the charges left. */
  readonly label = computed(() => {
    const current = this.item();
    this.i18n.lang();
    const parts = [current.description ? `${current.name}: ${current.description}` : current.name];
    const left = this.charges();
    if (left) {
      parts.push(this.i18n.t('accounting.slot.uses', { charges: left }));
    }
    return parts.join(' · ');
  });
}
