import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericChart, GenericChartPoint } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { DomainConsumption } from '../../data-access/ai-consumption.models';
import { domainLabel } from '../../data-access/ai-domain-labels';
import { formatPercent, formatUsd } from '../../data-access/decimal-usd';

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
 * "Others" slice. A visually hidden list brings every function with its cost and share, the
 * ones folded into "Others" included, for whoever cannot read the donut.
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
        <div class="chart-container" aria-hidden="true">
          <generic-chart
            type="donut"
            [caption]="'admin.aiConsumption.domainsRanking.shareChartCaption' | t"
            [data]="chartPoints()"
            [valueFormat]="formatShare"
          />
        </div>
        <ul
          class="tpi-sr-only"
          [attr.aria-label]="'admin.aiConsumption.domainsRanking.shareList' | t"
        >
          @for (row of breakdown(); track row.label) {
            <li>{{ row.label }}: {{ row.cost }} ({{ row.share }})</li>
          }
        </ul>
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

  /** Cost per name, biggest first: domains that read the same are added together. */
  private readonly ranked = computed<(readonly [string, number])[]>(() => {
    const costByLabel = new Map<string, number>();
    for (const item of this.items()) {
      const cost = Number(item.costUsd) || 0;
      if (cost > 0) {
        const label = domainLabel(item.domain, this.i18n);
        costByLabel.set(label, (costByLabel.get(label) ?? 0) + cost);
      }
    }
    return [...costByLabel].sort((a, b) => b[1] - a[1]);
  });

  /** Unrounded shares, so the donut total adds up to exactly 100 instead of 99.99… or 100.01. */
  protected readonly chartPoints = computed<GenericChartPoint[]>(() => {
    const ranked = this.ranked();
    // Four rows fit the kit's legend, so a fifth entry is the one that makes "Others" worth it.
    const rows =
      ranked.length > TOP_SHARES + 1
        ? [
            ...ranked.slice(0, TOP_SHARES),
            [
              this.i18n.t('admin.aiConsumption.domainsRanking.otherDomains'),
              ranked.slice(TOP_SHARES).reduce((sum, [, cost]) => sum + cost, 0),
            ] as const,
          ]
        : ranked;
    const total = rows.reduce((sum, [, cost]) => sum + cost, 0);
    return rows.map(([label, cost]) => ({ label, value: (cost / total) * 100 }));
  });

  /** Every function with its cost and share, none folded into "Others". */
  protected readonly breakdown = computed(() => {
    const locale = this.i18n.locale();
    const total = this.ranked().reduce((sum, [, cost]) => sum + cost, 0);
    return this.ranked().map(([label, cost]) => ({
      label,
      cost: formatUsd(cost.toFixed(4), locale),
      share: formatPercent((cost / total) * 100, locale),
    }));
  });

  protected readonly formatShare = (value: number): string =>
    formatPercent(value, this.i18n.locale());
}
