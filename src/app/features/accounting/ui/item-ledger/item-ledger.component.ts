import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericCoinDelta, GenericItemIcon, GenericSectionCard } from '@2026-p4-fe/ui';

import type { ItemLedgerEntry } from '../../data-access/item-ledger';
import { I18nPort, TPipe } from '../../../../core/i18n';

/**
 * Ledger of item movements beside the equipment: what was bought in the market and what was
 * spent on challenges, newest first. Same rows as the latest movements of the wallet.
 */
@Component({
  selector: 'app-item-ledger',
  imports: [GenericCoinDelta, GenericItemIcon, GenericSectionCard, TPipe],
  templateUrl: './item-ledger.component.html',
  styleUrl: './item-ledger.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemLedgerComponent {
  private readonly i18n = inject(I18nPort);

  readonly entries = input.required<readonly ItemLedgerEntry[]>();

  private readonly shortDate = computed(
    () =>
      new Intl.DateTimeFormat(this.i18n.locale(), {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
  );

  protected meta(entry: ItemLedgerEntry): string {
    this.i18n.lang();
    const type = this.i18n.t(`accounting.itemLedger.types.${entry.type}`);
    return `${type} · ${this.shortDate().format(entry.occurredAt)}`;
  }

  protected unit(entry: ItemLedgerEntry): string {
    this.i18n.lang();
    const one = Math.abs(entry.quantity) === 1;
    return this.i18n.t(`accounting.itemLedger.units.${one ? 'one' : 'other'}`);
  }
}
