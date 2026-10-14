import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericStat, GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { MonthConsumption } from '../../data-access/ai-consumption.models';
import { DecimalUsd, formatUsd } from '../../data-access/decimal-usd';
import { formatMonth } from '../../data-access/summary-month';

const MONTH = 'admin.aiConsumption.summary.month';

/**
 * What the month cost: the amount, the calls, the tokens, the ceiling and, while the month has not
 * ended, the linear projection of its close. A closed month leaves the projection out: it would be
 * the cost itself. Amounts are written from the strings the service sends, never from numbers.
 */
@Component({
  selector: 'app-month-metrics',
  standalone: true,
  imports: [GenericBadge, GenericStat, GenericTitle, TPipe],
  template: `
    <section class="metrics" aria-labelledby="month-metrics-title">
      <header>
        <generic-title id="month-metrics-title" [level]="2">
          {{ monthKeys + '.measured' | t: { month: monthLabel() } }}
        </generic-title>
        <generic-badge [tone]="month().isPartial ? 'gold' : 'neutral'">
          {{ (month().isPartial ? monthKeys + '.partial' : monthKeys + '.closed') | t }}
        </generic-badge>
      </header>
      <ul class="stats" role="list">
        <li>
          <generic-stat [label]="monthKeys + '.cost' | t" [value]="usd(month().costUsd)" />
        </li>
        <li>
          <generic-stat [label]="monthKeys + '.calls' | t" [value]="count(month().calls)" />
        </li>
        <li>
          <generic-stat [label]="monthKeys + '.tokensIn' | t" [value]="count(month().tokensIn)" />
        </li>
        <li>
          <generic-stat [label]="monthKeys + '.tokensOut' | t" [value]="count(month().tokensOut)" />
        </li>
        <li>
          <generic-stat [label]="monthKeys + '.ceiling' | t" [value]="usd(month().ceilingUsd)" />
        </li>
        @if (month().isPartial) {
          <li>
            <generic-stat
              [label]="monthKeys + '.projected' | t"
              [value]="usd(month().projectedCloseUsd)"
              [hint]="monthKeys + '.projectedHint' | t"
            />
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .metrics {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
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
export class MonthMetricsComponent {
  private readonly i18n = inject(I18nPort);

  /** The month the service measured. */
  readonly month = input.required<MonthConsumption>();

  protected readonly monthKeys = MONTH;

  protected readonly monthLabel = computed(() =>
    formatMonth(this.month().month, this.i18n.locale()),
  );

  /**
   * An amount in US dollars, without losing a decimal.
   *
   * @param amount amount as the service sends it.
   * @returns the amount for the admin.
   */
  protected usd(amount: DecimalUsd): string {
    return formatUsd(amount, this.i18n.locale());
  }

  /**
   * A whole number grouped by the language of the user.
   *
   * @param value calls or tokens.
   * @returns the number for the admin.
   */
  protected count(value: number): string {
    return new Intl.NumberFormat(this.i18n.locale()).format(value);
  }
}
