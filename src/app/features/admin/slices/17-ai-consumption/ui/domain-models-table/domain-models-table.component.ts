import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { ModelConsumption } from '../../data-access/ai-consumption.models';
import { formatUsd } from '../../data-access/decimal-usd';

/** Display row contract for GenericTable in the domain models view. */
export interface DomainModelRow extends GenericTableRow {
  [key: string]: string | number | boolean | null;
  key: string;
  providerKey: string;
  model: string;
  calls: number;
  callsFormatted: string;
  tokensFormatted: string;
  costFormatted: string;
  errors: number;
  errorsFormatted: string;
}

/**
 * Presentational table displaying the models used inside a domain and their consumption.
 * Uses institutional GenericTable.
 */
@Component({
  selector: 'app-domain-models-table',
  standalone: true,
  imports: [GenericTable, GenericTableCell, TPipe],
  template: `
    <section class="models-section" aria-labelledby="models-heading">
      <h3 id="models-heading" class="section-title">
        {{ 'admin.aiConsumption.domainDetail.modelsTitle' | t }}
      </h3>

      @if (models().length > 0) {
        <div
          class="table-wrapper"
          role="region"
          [attr.aria-label]="'admin.aiConsumption.domainDetail.modelsCaption' | t"
        >
          <generic-table
            [columns]="columns()"
            [rows]="rows()"
            [searchable]="false"
            [pageSize]="rows().length"
            [caption]="'admin.aiConsumption.domainDetail.modelsCaption' | t"
          >
            <ng-template genericTableCell="providerKey" let-row>
              <span class="provider-key">{{ row.providerKey }}</span>
            </ng-template>

            <ng-template genericTableCell="model" let-row>
              <span class="model-name">{{ row.model }}</span>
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

            <ng-template genericTableCell="errors" let-row>
              <span class="num-cell" [class.has-errors]="row.errors > 0">
                {{ row.errorsFormatted }}
              </span>
            </ng-template>
          </generic-table>
        </div>
      } @else {
        <p class="empty-models">
          {{ 'admin.aiConsumption.domainDetail.noModels' | t }}
        </p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .models-section {
      margin-top: 1.5rem;
    }
    .section-title {
      font-size: 1.125rem;
      font-weight: 700;
      color: var(--tpi-text, #f8fafc);
      margin: 0 0 1rem 0;
    }
    .table-wrapper {
      min-width: 0;
    }
    .provider-key {
      font-weight: 600;
      color: var(--tpi-text-secondary, #94a3b8);
    }
    .model-name {
      font-family: var(--font-arcade, monospace);
      font-weight: 600;
      color: var(--tpi-text, #f8fafc);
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
    .empty-models {
      color: var(--tpi-text-secondary, #94a3b8);
      font-style: italic;
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DomainModelsTableComponent {
  readonly models = input.required<readonly ModelConsumption[]>();

  private readonly i18n = inject(I18nPort);

  protected readonly columns = computed<GenericTableColumn[]>(() => [
    { key: 'providerKey', header: this.i18n.t('admin.aiConsumption.domainDetail.provider') },
    { key: 'model', header: this.i18n.t('admin.aiConsumption.domainDetail.model') },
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
      key: 'errors',
      header: this.i18n.t('admin.aiConsumption.domainsRanking.errors'),
      align: 'right',
    },
  ]);

  protected readonly rows = computed<DomainModelRow[]>(() => {
    const locale = this.i18n.locale();
    const numberFormatter = new Intl.NumberFormat(locale);

    return this.models().map(item => ({
      key: `${item.providerKey}-${item.model}`,
      providerKey: item.providerKey,
      model: item.model,
      calls: item.calls,
      callsFormatted: numberFormatter.format(item.calls),
      tokensFormatted: `${numberFormatter.format(item.tokensIn)} / ${numberFormatter.format(item.tokensOut)}`,
      costFormatted: formatUsd(item.costUsd, locale),
      errors: item.errors,
      errorsFormatted: numberFormatter.format(item.errors),
    }));
  });
}
