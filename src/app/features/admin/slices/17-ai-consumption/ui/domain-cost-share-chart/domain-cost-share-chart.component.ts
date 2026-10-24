import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericChart, GenericChartPoint } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { DomainConsumption } from '../../data-access/ai-consumption.models';
import { domainLabelKey } from '../../data-access/ai-domain-labels';
import { formatPercent } from '../../data-access/decimal-usd';

interface DomainShareItem {
  readonly label: string;
  /** Unrounded share, so the donut total adds up to exactly 100 instead of 99.99… or 100.01. */
  readonly percentExact: number;
}

/**
 * Presentational donut chart displaying the cost share of each domain. The legend names every
 * slice with its percentage and the SVG carries the same list as its label, so color is never the
 * only way to read it (WCAG 2.2 AA). The costs themselves are in the ranking table.
 */
@Component({
  selector: 'app-domain-cost-share-chart',
  standalone: true,
  imports: [GenericChart, TPipe],
  template: `
    <section class="share-chart-section" aria-labelledby="share-chart-heading">
      <h2 id="share-chart-heading" class="tpi-sr-only">
        {{ 'admin.aiConsumption.domainsRanking.shareChart' | t }}
      </h2>

      @if (hasCost()) {
        <div class="chart-container">
          <generic-chart
            type="donut"
            [caption]="'admin.aiConsumption.domainsRanking.shareChartCaption' | t"
            [data]="chartPoints()"
            [valueFormat]="formatShare"
          />
        </div>
      } @else {
        <p class="empty-notice">
          {{ 'admin.aiConsumption.domainsRanking.emptyCostDescription' | t }}
        </p>
      }
    </section>
  `,
  styleUrl: './domain-cost-share-chart.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DomainCostShareChartComponent {
  readonly items = input.required<readonly DomainConsumption[]>();

  private readonly i18n = inject(I18nPort);

  protected readonly shares = computed<DomainShareItem[]>(() => {
    const list = this.items();
    const total = list.reduce((sum, item) => sum + (Number(item.costUsd) || 0), 0);

    return list.map(item => {
      const numericCost = Number(item.costUsd) || 0;
      const pct = total > 0 ? (numericCost / total) * 100 : 0;
      return { label: this.i18n.t(domainLabelKey(item.domain)), percentExact: pct };
    });
  });

  protected readonly hasCost = computed(() => {
    return this.items().some(item => (Number(item.costUsd) || 0) > 0);
  });

  protected readonly chartPoints = computed<GenericChartPoint[]>(() => {
    return this.shares()
      .filter(item => item.percentExact > 0)
      .map(item => ({
        label: item.label,
        value: item.percentExact,
      }));
  });

  protected readonly formatShare = (value: number): string =>
    formatPercent(value, this.i18n.locale());
}
