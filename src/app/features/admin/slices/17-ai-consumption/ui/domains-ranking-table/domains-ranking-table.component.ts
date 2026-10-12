import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { ConsumptionFilters, DomainConsumption } from '../../data-access/ai-consumption.models';
import { domainLabelKey } from '../../data-access/ai-domain-labels';
import { toFilterParams } from '../../data-access/ai-consumption.service';
import { formatUsd } from '../../data-access/decimal-usd';

/**
 * Presentational table displaying the domain consumption ranking, preserving the order
 * given by the backend (highest cost first).
 */
@Component({
  selector: 'app-domains-ranking-table',
  standalone: true,
  imports: [RouterLink, TPipe],
  template: `
    <div class="table-container">
      <table
        class="ranking-table"
        [attr.aria-label]="'admin.aiConsumption.domainsRanking.tableCaption' | t"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'admin.aiConsumption.domainsRanking.domain' | t }}</th>
            <th scope="col" class="num-col">
              {{ 'admin.aiConsumption.domainsRanking.calls' | t }}
            </th>
            <th scope="col" class="num-col">
              {{ 'admin.aiConsumption.domainsRanking.tokens' | t }}
            </th>
            <th scope="col" class="num-col">{{ 'admin.aiConsumption.domainsRanking.cost' | t }}</th>
            <th scope="col" class="num-col">
              {{ 'admin.aiConsumption.domainsRanking.avgCost' | t }}
            </th>
            <th scope="col" class="num-col">
              {{ 'admin.aiConsumption.domainsRanking.errors' | t }}
            </th>
            <th scope="col" class="action-col"><span class="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          @for (item of rows(); track item.domain) {
            <tr>
              <td class="domain-name">
                <a
                  class="domain-link"
                  [routerLink]="['/admin/ai-consumption/domains', item.domain]"
                  [queryParams]="queryParams()"
                  [attr.aria-label]="
                    'admin.aiConsumption.domainsRanking.viewDetailAria' | t: { domain: item.label }
                  "
                >
                  {{ item.label }}
                </a>
              </td>
              <td class="num-col">{{ item.callsFormatted }}</td>
              <td class="num-col">{{ item.tokensFormatted }}</td>
              <td class="num-col cost-val">{{ item.costFormatted }}</td>
              <td class="num-col">{{ item.avgCostFormatted }}</td>
              <td class="num-col" [class.has-errors]="item.errors > 0">
                {{ item.errorsFormatted }}
              </td>
              <td class="action-col">
                <a
                  class="action-link"
                  [routerLink]="['/admin/ai-consumption/domains', item.domain]"
                  [queryParams]="queryParams()"
                  [attr.aria-label]="
                    'admin.aiConsumption.domainsRanking.viewDetailAria' | t: { domain: item.label }
                  "
                >
                  {{ 'admin.aiConsumption.domainsRanking.viewDetail' | t }}
                  <span aria-hidden="true">&rarr;</span>
                </a>
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .table-container {
      overflow-x: auto;
      border: 1px solid var(--tpi-border, #282f3d);
      border-radius: 6px;
      background: var(--tpi-surface, #1e1f21);
    }
    .ranking-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.875rem;
    }
    .ranking-table th,
    .ranking-table td {
      padding: 0.75rem 1rem;
      border-bottom: 1px solid var(--tpi-border, #282f3d);
      text-align: left;
    }
    .ranking-table th {
      color: var(--tpi-text-secondary, #94a3b8);
      font-weight: 600;
      white-space: nowrap;
      background: var(--tpi-surface-alt, #18191b);
    }
    .ranking-table tr:last-child td {
      border-bottom: none;
    }
    .domain-name {
      font-weight: 600;
    }
    .domain-link {
      color: var(--tpi-text, #f8fafc);
      text-decoration: none;
    }
    .domain-link:hover,
    .domain-link:focus-visible {
      text-decoration: underline;
      color: var(--tpi-primary, #60a5fa);
    }
    .num-col {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .cost-val {
      font-family: var(--font-arcade, monospace);
      font-weight: 600;
    }
    .has-errors {
      color: var(--tpi-danger, #f87171);
    }
    .action-col {
      text-align: right;
      white-space: nowrap;
    }
    .action-link {
      color: var(--tpi-primary, #60a5fa);
      text-decoration: none;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
    }
    .action-link:hover,
    .action-link:focus-visible {
      text-decoration: underline;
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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DomainsRankingTableComponent {
  readonly items = input.required<readonly DomainConsumption[]>();
  readonly filters = input<ConsumptionFilters>({ includeNonAi: false });

  private readonly i18n = inject(I18nPort);

  protected readonly queryParams = computed(() => {
    return toFilterParams(this.filters());
  });

  protected readonly rows = computed(() => {
    const locale = this.i18n.locale();
    const numberFormatter = new Intl.NumberFormat(locale);

    return this.items().map(item => ({
      domain: item.domain,
      label: this.i18n.t(domainLabelKey(item.domain)),
      calls: item.calls,
      callsFormatted: numberFormatter.format(item.calls),
      tokensFormatted: `${numberFormatter.format(item.tokensIn)} / ${numberFormatter.format(item.tokensOut)}`,
      costFormatted: formatUsd(item.costUsd, locale),
      avgCostFormatted: formatUsd(item.avgCostPerCallUsd, locale),
      errors: item.errors,
      errorsFormatted:
        item.errors > 0 ? `${numberFormatter.format(item.errors)} (${item.errorRatePct} %)` : '0',
    }));
  });
}
