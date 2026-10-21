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
      <ul class="stats" role="list" [class.closed]="!month().isPartial">
        <li class="item">
          <generic-stat [label]="monthKeys + '.cost' | t" [value]="usd(month().costUsd)" />
        </li>
        <li class="item">
          <generic-stat [label]="monthKeys + '.calls' | t" [value]="count(month().calls)" />
        </li>
        <li class="item">
          <generic-stat [label]="monthKeys + '.tokensIn' | t" [value]="count(month().tokensIn)" />
        </li>
        <li class="item">
          <generic-stat [label]="monthKeys + '.tokensOut' | t" [value]="count(month().tokensOut)" />
        </li>
        <li class="item">
          <generic-stat [label]="monthKeys + '.ceiling' | t" [value]="usd(month().ceilingUsd)" />
        </li>
        @if (month().isPartial) {
          <li class="item">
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
    /* Six figures: one row, three by two, two by three or one column. Five once the month is
       closed: one row, three plus two, or one column (two columns would leave a lone card). Never a
       lone card. The columns follow the width the block gets, not the window (the shell keeps a
       sidebar). */
    :host {
      display: block;
      container-type: inline-size;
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
      --cards: 6;
      display: grid;
      grid-template-columns: repeat(var(--cards), minmax(0, 1fr));
      grid-auto-rows: 1fr;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .stats.closed {
      --cards: 5;
    }

    @container (max-width: 60rem) {
      .stats {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }

    @container (max-width: 30rem) {
      .stats {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      /* Five figures in two columns would end in a lone card (2 + 2 + 1): a closed month stacks. */
      .stats.closed {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @container (max-width: 16rem) {
      .stats {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    /* Every card as tall as the tallest of its row, whatever the length of its hint: the host of
       GenericStat is a block, so making it a grid lets the kit's card stretch to the row. */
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
