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

import {
  coinsBalanceOf,
  movementParts,
  type WalletMovement,
} from '../../data-access/accounting-movements';
import type { ItemArt } from '../../data-access/item-art';
import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ResourceAmountComponent } from '../resource-amount/resource-amount.component';

/** Movements the card lists: the latest ones; "Ver más" opens the full list. */
export const ITEM_LEDGER_ROWS = 10;

/**
 * Ledger of item movements under the equipment: purchases, charges spent or given back and
 * revocations, newest first. Same card and rows as the latest movements of the wallet.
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

  readonly movements = input.required<readonly WalletMovement[]>();
  /** Course whose full list of item movements "Ver más" opens. */
  readonly courseId = input.required<string>();
  readonly loading = input(false);
  readonly error = input(false);
  /** Internal path of the challenge the student came from, kept by "Ver más". */
  readonly returnTo = input<string | null>(null);

  /** Asks to read the ledger again after a failure. */
  readonly retry = output<void>();

  /** The latest {@link ITEM_LEDGER_ROWS} movements; "Ver más" opens the full list. */
  protected readonly latest = computed(() => this.movements().slice(0, ITEM_LEDGER_ROWS));

  protected readonly moreParams = computed(() => {
    const returnTo = this.returnTo();
    return {
      course: this.courseId(),
      resource: 'items',
      ...(returnTo ? { returnTo } : {}),
    };
  });

  protected meta(movement: WalletMovement): string {
    this.i18n.lang();
    return this.regionalFormat.dateTime(movement.occurredAt);
  }

  /** Every resource moved by the transaction, exactly as in the full movements list. */
  protected parts(movement: WalletMovement): readonly WalletMovement[] {
    return movementParts(movement);
  }

  protected itemArt(movement: WalletMovement): ItemArt {
    return this.parts(movement).find(part => part.item)?.item?.art ?? { kind: 'chest', tier: 1 };
  }

  protected isPurchase(movement: WalletMovement): boolean {
    return this.parts(movement).some(part => part.item?.purchase);
  }

  protected unitLabel(movement: WalletMovement): string {
    this.i18n.lang();
    if (movement.item) {
      const count = Math.abs(movement.amount) === 1 ? 'One' : 'Other';
      return this.i18n.t(`accounting.itemLedger.units.${movement.item.unit}${count}`);
    }
    if (movement.resource === 'xp') {
      return this.i18n.t('accounting.movements.units.xp');
    }
    const count = Math.abs(movement.amount) === 1 ? 'One' : 'Other';
    const resource = movement.resource === 'lives' ? 'life' : 'coin';
    return this.i18n.t(`accounting.movements.units.${resource}${count}`);
  }

  protected balanceLabel(movement: WalletMovement): string | null {
    const balance = coinsBalanceOf(movement);
    if (balance === null) return null;
    this.i18n.lang();
    return this.i18n.t('accounting.movements.balanceAfter', {
      balance: this.regionalFormat.number(balance),
    });
  }
}
