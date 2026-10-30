import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericStat } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { salesNumberFormat } from '../../data-access/sales-summary.format';

/** Presentational stat cards of the sales summary: coins spent and order counts. */
@Component({
  selector: 'app-sales-summary-stats',
  imports: [GenericStat, TPipe],
  template: `
    <div class="stats">
      <generic-stat
        icon="coin"
        tone="gold"
        [label]="'salesSummary.stats.totalCoinsSpent' | t"
        [value]="format().format(totalCoinsSpent())"
      />
      <generic-stat
        icon="check"
        tone="success"
        [label]="'salesSummary.stats.confirmedOrders' | t"
        [value]="format().format(confirmedOrders())"
      />
      <generic-stat
        icon="alert"
        tone="danger"
        [label]="'salesSummary.stats.failedOrders' | t"
        [value]="format().format(failedOrders())"
      />
      <generic-stat
        icon="coin"
        [label]="'marketplace.professor.analysis.averagePerOrder' | t"
        [value]="averagePerOrder() === null ? '—' : format().format(averagePerOrder()!)"
      />
    </div>
  `,
  styleUrl: './sales-summary-stats.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesSummaryStatsComponent {
  private readonly i18n = inject(I18nPort);

  /** Number format of the active language. */
  protected readonly format = computed(() => salesNumberFormat(this.i18n.lang()));

  readonly totalCoinsSpent = input.required<number>();
  readonly confirmedOrders = input.required<number>();
  readonly failedOrders = input.required<number>();
  /** Coins per confirmed order, rounded; `null` without confirmed orders. */
  readonly averagePerOrder = input<number | null>(null);
}
