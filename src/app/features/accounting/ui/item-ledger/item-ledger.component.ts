import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton, GenericEmptyState, GenericItemIcon, GenericSkeleton } from '@2026-p4-fe/ui';

import type { ItemLedgerEntry } from '../../data-access/item-ledger';
import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';

/** Movements the panel lists: the latest ones; its footer opens the full list. */
export const ITEM_LEDGER_ROWS = 10;

/**
 * Ledger of item movements, listed in the side panel of the backpack: purchases, charges spent or
 * given back and revocations, newest first. The panel draws its title and footer; this is the body.
 */
@Component({
  selector: 'app-item-ledger',
  imports: [GenericButton, GenericEmptyState, GenericItemIcon, GenericSkeleton, TPipe],
  templateUrl: './item-ledger.component.html',
  styleUrl: './item-ledger.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemLedgerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  readonly entries = input.required<readonly ItemLedgerEntry[]>();
  readonly loading = input(false);
  readonly error = input(false);

  /** Asks to read the ledger again after a failure. */
  readonly retry = output<void>();

  /** The latest {@link ITEM_LEDGER_ROWS} movements. */
  protected readonly latest = computed(() => this.entries().slice(0, ITEM_LEDGER_ROWS));

  protected meta(entry: ItemLedgerEntry): string {
    this.i18n.lang();
    return `${this.i18n.t(entry.kindKey)} · ${this.regionalFormat.dateTime(entry.occurredAt)}`;
  }

  /** The change with its sign, as the design draws it: `+1`, `−1`. */
  protected signed(amount: number): string {
    return `${amount > 0 ? '+' : '−'}${this.regionalFormat.number(Math.abs(amount))}`;
  }

  /** What a screen reader hears after the sign: the unit that moved, e.g. "unidad" or "usos". */
  protected spoken(entry: ItemLedgerEntry): string {
    this.i18n.lang();
    const amount = Math.abs(entry.amount ?? 0);
    const count = amount === 1 ? 'One' : 'Other';
    const sign = (entry.amount ?? 0) > 0 ? '+' : '−';
    return `${sign}${this.regionalFormat.number(amount)} ${this.i18n.t(
      `accounting.itemLedger.units.${entry.unit}${count}`,
    )}`;
  }
}
