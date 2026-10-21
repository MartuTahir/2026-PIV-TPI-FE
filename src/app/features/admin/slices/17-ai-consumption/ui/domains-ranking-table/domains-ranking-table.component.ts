import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { ConsumptionFilters, DomainConsumption } from '../../data-access/ai-consumption.models';
import { domainLabelKey } from '../../data-access/ai-domain-labels';
import { toFilterParams } from '../../data-access/ai-consumption.service';
import { formatPercent, formatUsd } from '../../data-access/decimal-usd';

/** Display row contract for the GenericTable in the domains ranking view. */
export interface DomainsRankingRow extends GenericTableRow {
  [key: string]: string | number | boolean | null;
  domain: string;
  label: string;
  calls: number;
  callsFormatted: string;
  tokensFormatted: string;
  costFormatted: string;
  avgCostFormatted: string;
  errors: number;
  errorsFormatted: string;
}

/**
 * Presentational table displaying the domain consumption ranking, preserving the order
 * given by the backend (highest cost first). Uses institutional GenericTable.
 */
@Component({
  selector: 'app-domains-ranking-table',
  standalone: true,
  imports: [GenericTable, GenericTableCell, RouterLink, TPipe],
  template: `
    <div
      class="table-wrapper"
      role="region"
      [attr.aria-label]="'admin.aiConsumption.domainsRanking.tableCaption' | t"
    >
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [searchable]="false"
        [pageSize]="rows().length"
        [caption]="'admin.aiConsumption.domainsRanking.tableCaption' | t"
      >
        <ng-template genericTableCell="domain" let-row>
          <a
            class="domain-link"
            [routerLink]="['/admin/ai-consumption/domains', row.domain]"
            [queryParams]="queryParams()"
          >
            {{ row.label }}
          </a>
        </ng-template>

        <ng-template genericTableCell="calls" let-row>
          <span class="num-cell">{{ row.callsFormatted }}</span>
        </ng-template>

        <ng-template genericTableCell="tokens" let-row>
          <span class="num-cell">{{ row.tokensFormatted }}</span>
        </ng-template>

        <ng-template genericTableCell="cost" let-row>
          <span class="num-cell cost-val">{{ row.costFormatted }}</span>
        </ng-template>

        <ng-template genericTableCell="avgCost" let-row>
          <span class="num-cell">{{ row.avgCostFormatted }}</span>
        </ng-template>

        <ng-template genericTableCell="errors" let-row>
          <span class="num-cell" [class.has-errors]="row.errors > 0">
            {{ row.errorsFormatted }}
          </span>
        </ng-template>

        <ng-template genericTableCell="action" let-row>
          <a
            class="action-link"
            [routerLink]="['/admin/ai-consumption/domains', row.domain]"
            [queryParams]="queryParams()"
            [attr.aria-label]="
              'admin.aiConsumption.domainsRanking.viewDetailAria' | t: { domain: row.label }
            "
          >
            {{ 'admin.aiConsumption.domainsRanking.viewDetail' | t }}
            <span aria-hidden="true">&rarr;</span>
          </a>
        </ng-template>
      </generic-table>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .table-wrapper {
      min-width: 0;
    }
    .domain-link {
      color: var(--tpi-text, #f8fafc);
      font-weight: 600;
      text-decoration: none;
    }
    .domain-link:hover,
    .domain-link:focus-visible {
      text-decoration: underline;
      color: var(--tpi-primary, #60a5fa);
    }
    .num-cell {
      display: block;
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
    .action-link {
      color: var(--tpi-primary, #60a5fa);
      text-decoration: none;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      white-space: nowrap;
    }
    .action-link:hover,
    .action-link:focus-visible {
      text-decoration: underline;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DomainsRankingTableComponent {
  readonly items = input.required<readonly DomainConsumption[]>();
  readonly filters = input<ConsumptionFilters>({ includeNonAi: false });
  readonly viewMode = input<ViewMode>('list');

  private readonly i18n = inject(I18nPort);

  protected readonly columns = computed<GenericTableColumn[]>(() => [
    { key: 'domain', header: this.i18n.t('admin.aiConsumption.domainsRanking.domain') },
    {
      key: 'calls',
      header: this.i18n.t('admin.aiConsumption.domainsRanking.calls'),
      align: 'right',
    },
    {
      key: 'tokens',
      header: this.i18n.t('admin.aiConsumption.domainsRanking.tokens'),
      align: 'right',
    },
    { key: 'cost', header: this.i18n.t('admin.aiConsumption.domainsRanking.cost'), align: 'right' },
    {
      key: 'avgCost',
      header: this.i18n.t('admin.aiConsumption.domainsRanking.avgCost'),
      align: 'right',
    },
    {
      key: 'errors',
      header: this.i18n.t('admin.aiConsumption.domainsRanking.errors'),
      align: 'right',
    },
    {
      key: 'action',
      header: this.i18n.t('admin.aiConsumption.domainsRanking.actions'),
      align: 'right',
    },
  ]);

  protected readonly queryParams = computed(() => {
    const params: Record<string, string | number | boolean> = {
      ...toFilterParams(this.filters()),
    };
    if (this.viewMode() === 'cards') {
      params['view'] = 'cards';
    }
    return params;
  });

  protected readonly rows = computed<DomainsRankingRow[]>(() => {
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
        item.errors > 0
          ? `${numberFormatter.format(item.errors)} (${formatPercent(item.errorRatePct, locale)})`
          : '0',
    }));
  });
}
