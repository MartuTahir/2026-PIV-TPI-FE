import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericEmptyState,
  GenericItemIcon,
  GenericSectionCard,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import type { ItemLedgerEntry } from '../../data-access/item-ledger';
import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ResourceAmountComponent } from '../resource-amount/resource-amount.component';

/** Movements the card lists: the latest ones, so it never scrolls nor grows. */
export const ITEM_LEDGER_ROWS = 10;

/**
 * Ledger of item movements beside the equipment: purchases, charges spent or given back and
 * revocations, newest first. Same rows as the latest movements of the wallet.
 */
@Component({
  selector: 'app-item-ledger',
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericEmptyState,
    GenericItemIcon,
    GenericSectionCard,
    GenericSkeleton,
    ResourceAmountComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './item-ledger.component.html',
  styleUrl: './item-ledger.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemLedgerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  readonly entries = input.required<readonly ItemLedgerEntry[]>();
  /** Course whose full list of item movements "Ver más" opens. */
  readonly courseId = input.required<string>();
  readonly loading = input(false);
  readonly error = input(false);
  /** Internal path of the challenge the student came from, kept by "Ver más". */
  readonly returnTo = input<string | null>(null);

  /** Asks to read the ledger again after a failure. */
  readonly retry = output<void>();

  /** The latest {@link ITEM_LEDGER_ROWS} movements; "Ver más" opens the full list. */
  protected readonly latest = computed(() => this.entries().slice(0, ITEM_LEDGER_ROWS));

  protected readonly moreParams = computed(() => {
    const returnTo = this.returnTo();
    return {
      course: this.courseId(),
      resource: 'items',
      ...(returnTo ? { returnTo } : {}),
    };
  });

  protected meta(entry: ItemLedgerEntry): string {
    this.i18n.lang();
    return `${this.i18n.t(entry.kindKey)} · ${this.regionalFormat.dateTime(entry.occurredAt)}`;
  }

  protected unitLabel(entry: ItemLedgerEntry): string {
    this.i18n.lang();
    const count = Math.abs(entry.amount ?? 0) === 1 ? 'One' : 'Other';
    return this.i18n.t(`accounting.itemLedger.units.${entry.unit}${count}`);
  }
}
