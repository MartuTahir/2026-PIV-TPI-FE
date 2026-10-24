import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericChart, GenericChartPoint } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { DomainConsumption } from '../../data-access/ai-consumption.models';
import { domainLabelKey } from '../../data-access/ai-domain-labels';
import { formatPercent } from '../../data-access/decimal-usd';

/**
 * Functions named on their own; the rest is added up as "Others". The kit's donut draws its legend
 * inside a fixed 300 × 160 box that holds four rows and about sixteen characters per name: more
 * rows, or longer names, are cut off. TODO: ask the UI kit for a legend that fits its box.
 */
const TOP_SHARES = 3;

/**
 * Presentational donut chart displaying the cost share of each function. The legend names every
 * slice with its percentage and the SVG carries the same list as its label, so color is never the
 * only way to read it (WCAG 2.2 AA). Domains that resolve to the same name (unknown ones read as
 * unattributed) are added together, and what comes after the biggest {@link TOP_SHARES} is one
 * "Others" slice. The costs themselves are in the ranking table.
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

      @if (chartPoints().length > 0) {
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

  /** Unrounded shares, so the donut total adds up to exactly 100 instead of 99.99… or 100.01. */
  protected readonly chartPoints = computed<GenericChartPoint[]>(() => {
    const costByLabel = new Map<string, number>();
    for (const item of this.items()) {
      const cost = Number(item.costUsd) || 0;
      if (cost > 0) {
        const label = this.i18n.t(domainLabelKey(item.domain));
        costByLabel.set(label, (costByLabel.get(label) ?? 0) + cost);
      }
    }
    const ranked = [...costByLabel].sort((a, b) => b[1] - a[1]);
    const others = ranked.slice(TOP_SHARES).reduce((sum, [, cost]) => sum + cost, 0);
    const rows =
      others > 0 && ranked.length > TOP_SHARES + 1
        ? [
            ...ranked.slice(0, TOP_SHARES),
            [this.i18n.t('admin.aiConsumption.domainsRanking.otherDomains'), others] as const,
          ]
        : ranked;
    const total = rows.reduce((sum, [, cost]) => sum + cost, 0);
    return rows.map(([label, cost]) => ({ label, value: (cost / total) * 100 }));
  });

  protected readonly formatShare = (value: number): string =>
    formatPercent(value, this.i18n.locale());
}
