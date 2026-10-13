import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { GenericStat, GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { FundsBalance } from '../../data-access/ai-consumption.models';
import { DecimalUsd, formatUsd } from '../../data-access/decimal-usd';

const BALANCE = 'admin.aiConsumption.summary.balance';

/**
 * Total balance of the providers with usage: what was funded, what was consumed and what remains.
 * The remaining amount may be negative when a provider was overspent, and keeps its sign.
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
        <li>
          <generic-stat [label]="balanceKey + '.funded' | t" [value]="usd(balance().fundedUsd)" />
        </li>
        <li>
          <generic-stat
            [label]="balanceKey + '.consumed' | t"
            [value]="usd(balance().consumedUsd)"
          />
        </li>
        <li>
          <generic-stat
            [label]="balanceKey + '.remaining' | t"
            [value]="usd(balance().remainingUsd)"
          />
        </li>
      </ul>
    </section>
  `,
  styles: `
    :host {
      display: block;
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
      grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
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
   * An amount in US dollars, without losing a decimal.
   *
   * @param amount amount as the service sends it.
   * @returns the amount for the admin.
   */
  protected usd(amount: DecimalUsd): string {
    return formatUsd(amount, this.i18n.locale());
  }
}
