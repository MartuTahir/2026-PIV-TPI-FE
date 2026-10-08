import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericStat } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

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
        [value]="totalCoinsSpent()"
      />
      <generic-stat
        icon="check"
        tone="success"
        [label]="'salesSummary.stats.confirmedOrders' | t"
        [value]="confirmedOrders()"
      />
      <generic-stat
        icon="alert"
        tone="danger"
        [label]="'salesSummary.stats.failedOrders' | t"
        [value]="failedOrders()"
      />
    </div>
  `,
  styleUrl: './sales-summary-stats.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesSummaryStatsComponent {
  readonly totalCoinsSpent = input.required<number>();
  readonly confirmedOrders = input.required<number>();
  readonly failedOrders = input.required<number>();
}
