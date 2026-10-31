import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCoinDelta,
  GenericEmptyState,
  GenericItemIcon,
  GenericSectionCard,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import type { ItemLedgerEntry } from '../../data-access/item-ledger';
import { I18nPort, TPipe } from '../../../../core/i18n';

/**
 * Ledger of item movements beside the equipment: purchases, charges spent or given back and
 * revocations, newest first. Same rows as the latest movements of the wallet.
 */
@Component({
  selector: 'app-item-ledger',
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCoinDelta,
    GenericEmptyState,
    GenericItemIcon,
    GenericSectionCard,
    GenericSkeleton,
    RouterLink,
    TPipe,
  ],
  templateUrl: './item-ledger.component.html',
  styleUrl: './item-ledger.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemLedgerComponent {
  private readonly i18n = inject(I18nPort);

  readonly entries = input.required<readonly ItemLedgerEntry[]>();
  /** Course whose full list of item movements "Ver más" opens. */
  readonly courseId = input.required<string>();
  readonly loading = input(false);
  readonly error = input(false);

  /** Asks to read the ledger again after a failure. */
  readonly retry = output<void>();

  protected readonly moreParams = computed(() => ({
    course: this.courseId(),
    resource: 'items',
  }));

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
    return `${this.i18n.t(entry.kindKey)} · ${this.shortDate().format(entry.occurredAt)}`;
  }

  protected unitLabel(entry: ItemLedgerEntry): string {
    this.i18n.lang();
    const count = Math.abs(entry.amount ?? 0) === 1 ? 'One' : 'Other';
    return this.i18n.t(`accounting.itemLedger.units.${entry.unit}${count}`);
  }
}
