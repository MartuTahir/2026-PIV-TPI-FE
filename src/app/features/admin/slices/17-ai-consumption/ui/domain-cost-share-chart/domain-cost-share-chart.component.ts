import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericChart, GenericChartPoint } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { DomainConsumption } from '../../data-access/ai-consumption.models';
import { domainLabelKey } from '../../data-access/ai-domain-labels';
import { formatPercent, formatUsd } from '../../data-access/decimal-usd';

interface DomainShareItem {
  readonly domain: string;
  readonly label: string;
  readonly costUsd: string;
  readonly costFormatted: string;
  readonly percentNumber: number;
  readonly percentFormatted: string;
}

/**
 * Presentational donut chart displaying the cost share of each domain, along with an
 * accessible breakdown table to guarantee WCAG 2.2 AA compliance (no color-only conveyance).
 */
@Component({
  selector: 'app-domain-cost-share-chart',
  standalone: true,
  imports: [GenericChart, TPipe],
  template: `
    <section class="share-chart-section" aria-labelledby="share-chart-heading">
      <h3 id="share-chart-heading" class="sr-only">
        {{ 'admin.aiConsumption.domainsRanking.shareChart' | t }}
      </h3>

      @if (hasCost()) {
        <div class="chart-layout">
          <div class="chart-container">
            <generic-chart
              type="donut"
              [caption]="'admin.aiConsumption.domainsRanking.shareChartCaption' | t"
              [data]="chartPoints()"
            />
          </div>

          <div class="table-container">
            <table
              class="share-table"
              [attr.aria-label]="'admin.aiConsumption.domainsRanking.shareList' | t"
            >
              <thead>
                <tr>
                  <th scope="col">{{ 'admin.aiConsumption.domainsRanking.domain' | t }}</th>
                  <th scope="col" class="num-col">
                    {{ 'admin.aiConsumption.domainsRanking.cost' | t }}
                  </th>
                  <th scope="col" class="num-col">
                    {{ 'admin.aiConsumption.domainsRanking.shareChart' | t }}
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (item of shares(); track item.domain) {
                  <tr>
                    <td>{{ item.label }}</td>
                    <td class="num-col">{{ item.costFormatted }}</td>
                    <td class="num-col share-pct">{{ item.percentFormatted }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      } @else {
        <p class="empty-notice">
          {{ 'admin.aiConsumption.domainsRanking.emptyDescription' | t }}
        </p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 1.5rem;
    }
    .share-chart-section {
      background: var(--tpi-surface, #1e1f21);
      border: 1px solid var(--tpi-border, #282f3d);
      border-radius: 6px;
      padding: 1.25rem;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
    .chart-layout {
      display: grid;
      grid-template-columns: 1fr;
      gap: 1.5rem;
      align-items: center;
    }
    @media (min-width: 48rem) {
      .chart-layout {
        grid-template-columns: minmax(240px, 320px) 1fr;
      }
    }
    .chart-container {
      display: flex;
      justify-content: center;
    }
    .table-container {
      overflow-x: auto;
    }
    .share-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.875rem;
    }
    .share-table th,
    .share-table td {
      padding: 0.5rem 0.75rem;
      text-align: left;
      border-bottom: 1px solid var(--tpi-border, #282f3d);
    }
    .share-table th {
      color: var(--tpi-text-secondary, #94a3b8);
      font-weight: 600;
    }
    .share-table td {
      color: var(--tpi-text, #f8fafc);
    }
    .num-col {
      text-align: right;
    }
    .share-pct {
      font-family: var(--font-arcade, monospace);
      font-weight: 600;
    }
    .empty-notice {
      color: var(--tpi-text-secondary, #94a3b8);
      font-style: italic;
      text-align: center;
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DomainCostShareChartComponent {
  readonly items = input.required<readonly DomainConsumption[]>();

  private readonly i18n = inject(I18nPort);

  protected readonly shares = computed<DomainShareItem[]>(() => {
    const list = this.items();
    const locale = this.i18n.locale();
    const total = list.reduce((sum, item) => sum + (Number(item.costUsd) || 0), 0);

    return list.map(item => {
      const numericCost = Number(item.costUsd) || 0;
      const pct = total > 0 ? (numericCost / total) * 100 : 0;
      return {
        domain: item.domain,
        label: this.i18n.t(domainLabelKey(item.domain)),
        costUsd: item.costUsd,
        costFormatted: formatUsd(item.costUsd, locale),
        percentNumber: Math.round(pct * 100) / 100,
        percentFormatted: formatPercent(pct, locale),
      };
    });
  });

  protected readonly hasCost = computed(() => {
    return this.items().some(item => (Number(item.costUsd) || 0) > 0);
  });

  protected readonly chartPoints = computed<GenericChartPoint[]>(() => {
    return this.shares()
      .filter(item => item.percentNumber > 0)
      .map(item => ({
        label: item.label,
        value: item.percentNumber,
      }));
  });
}
