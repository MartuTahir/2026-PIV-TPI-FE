import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericStat, GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { FundsBalance } from '../../data-access/ai-consumption.models';
import { DecimalUsd, formatUsd, sameUsdAmount } from '../../data-access/decimal-usd';

const BALANCE = 'admin.aiConsumption.summary.balance';

/**
 * Total balance of the providers with usage: what was funded, what was consumed and what remains.
 * The remaining amount may be negative when a provider was overspent, and keeps its sign. With a
 * funded total of zero there is nothing to subtract from, so it says that no funds were
 * contributed instead of a negative number. The summary carries the amount, not whether the admin
 * declared it, so the text claims nothing about a declaration: a zero declared on purpose and a
 * zero never declared read the same until the contract tells them apart.
 */
@Component({
  selector: 'app-funds-balance',
  standalone: true,
  imports: [GenericStat, GenericTitle, TPipe],
  template: `
    <section class="balance" aria-labelledby="funds-balance-title">
      <generic-title id="funds-balance-title" [level]="2">
        {{ balanceKey + '.title' | t }}
      </generic-title>
      <p class="hint">{{ balanceKey + '.hint' | t }}</p>
      <ul class="stats" role="list">
        <li class="item">
          <generic-stat [label]="balanceKey + '.funded' | t" [value]="usd(balance().fundedUsd)" />
        </li>
        <li class="item">
          <generic-stat
            [label]="balanceKey + '.consumed' | t"
            [value]="usd(balance().consumedUsd)"
          />
        </li>
        <li class="item">
          <generic-stat
            [label]="balanceKey + '.remaining' | t"
            [value]="noFunds() ? (balanceKey + '.noFunds' | t) : usd(balance().remainingUsd)"
          />
        </li>
      </ul>
    </section>
  `,
  styles: `
    /* Three figures: one row of three or one column, never two and a lone card. The columns follow
       the width the block gets, not the window (the shell keeps a sidebar). */
    :host {
      display: block;
      container-type: inline-size;
    }
    .balance {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .hint {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    @container (max-width: 30rem) {
      .stats {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    /* Every card as tall as the tallest of its row: the host of GenericStat is a block, so making
       it a grid lets the kit's card stretch to the row. */
    .item {
      display: grid;
      min-width: 0;
    }
    .item > generic-stat {
      display: grid;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FundsBalanceComponent {
  private readonly i18n = inject(I18nPort);

  /** Funds of the providers with usage. */
  readonly balance = input.required<FundsBalance>();

  protected readonly balanceKey = BALANCE;

  /**
   * True when the funded total is zero, whatever zeros the amount is written with. It does not
   * tell a zero the admin declared from one that was never declared: the contract does not say.
   */
  protected readonly noFunds = computed(() => sameUsdAmount(this.balance().fundedUsd, '0'));

  /**
   * An amount in US dollars, without losing a decimal.
   *
   * @param amount amount as the service sends it.
   * @returns the amount for the admin.
   */
  protected usd(amount: DecimalUsd): string {
    return formatUsd(amount, this.i18n.locale());
  }
}
