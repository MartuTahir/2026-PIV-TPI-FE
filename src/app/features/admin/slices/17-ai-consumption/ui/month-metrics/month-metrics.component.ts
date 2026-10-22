import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericStat, GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';

import { MonthConsumption } from '../../data-access/ai-consumption.models';
import { DecimalUsd, formatUsd } from '../../data-access/decimal-usd';
import { formatMonth } from '../../data-access/summary-month';
import { AI_CONSUMPTION_HELP_TOPICS } from '../../help-topics';

const MONTH = 'admin.aiConsumption.summary.month';

/**
 * What the month cost: the amount, the calls, the tokens, the ceiling and, while the month has not
 * ended, the linear projection of its close. A closed month leaves the projection out: it would be
 * the cost itself. Amounts are written from the strings the service sends, never from numbers.
 */
@Component({
  selector: 'app-month-metrics',
  standalone: true,
  imports: [GenericBadge, GenericStat, GenericTitle, HelpHintComponent, TPipe],
  template: `
    <section class="metrics" aria-labelledby="month-metrics-title">
      <header>
        <div class="title-row">
          <generic-title id="month-metrics-title" [level]="2">
            {{ monthKeys + '.measured' | t: { month: monthLabel() } }}
          </generic-title>
          <app-help-hint [topic]="help.monthMetrics" />
        </div>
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
  styleUrl: './month-metrics.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonthMetricsComponent {
  private readonly i18n = inject(I18nPort);

  /** The month the service measured. */
  readonly month = input.required<MonthConsumption>();

  protected readonly monthKeys = MONTH;
  protected readonly help = AI_CONSUMPTION_HELP_TOPICS;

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
