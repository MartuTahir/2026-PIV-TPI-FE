import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericChart,
  GenericChartPoint,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { RegionalFormatService } from '../../../../../../core/format';

import { ProviderTokens } from '../../data-access/systems-aggregate';

const KEY = 'admin.aiConsumption.systems';

/**
 * Tokens of each provider in the period: a bar chart of the total tokens and, as its text
 * alternative, a table with the calls and the input, output and total tokens of every provider.
 */
@Component({
  selector: 'app-provider-tokens',
  standalone: true,
  imports: [GenericChart, GenericTable, TPipe],
  template: `
    <section class="provider-tokens" aria-labelledby="provider-tokens-heading">
      <h2 id="provider-tokens-heading" class="section-title">
        {{ 'admin.aiConsumption.systems.providersTitle' | t }}
      </h2>
      <div class="layout">
        <generic-chart
          type="bar"
          valueAxis
          [caption]="'admin.aiConsumption.systems.providersChart' | t"
          [data]="points()"
          [valueFormat]="formatNumber"
          [summaryText]="summary"
        />
        <generic-table
          [columns]="columns()"
          [rows]="rows()"
          [searchable]="false"
          [pageSize]="rows().length"
          [caption]="'admin.aiConsumption.systems.providersCaption' | t"
        />
      </div>
    </section>
  `,
  styleUrl: './provider-tokens.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProviderTokensComponent {
  /** Providers, most tokens first. */
  readonly providers = input.required<readonly ProviderTokens[]>();

  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  protected readonly points = computed<GenericChartPoint[]>(() =>
    this.providers().map(provider => ({ label: provider.providerKey, value: provider.tokens })),
  );

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'providerKey', header: this.i18n.t(`${KEY}.provider`) },
      { key: 'calls', header: this.i18n.t(`${KEY}.calls`), align: 'right' },
      { key: 'tokensIn', header: this.i18n.t(`${KEY}.tokensIn`), align: 'right' },
      { key: 'tokensOut', header: this.i18n.t(`${KEY}.tokensOut`), align: 'right' },
      { key: 'tokens', header: this.i18n.t(`${KEY}.tokensTotal`), align: 'right' },
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() =>
    this.providers().map(provider => ({
      providerKey: provider.providerKey,
      calls: this.formatNumber(provider.calls),
      tokensIn: this.formatNumber(provider.tokensIn),
      tokensOut: this.formatNumber(provider.tokensOut),
      tokens: this.formatNumber(provider.tokens),
    })),
  );

  protected readonly formatNumber = (value: number): string => this.regionalFormat.number(value);

  protected readonly summary = (count: number, max: string): string =>
    this.i18n.t(`${KEY}.chartSummary`, { count, max });
}
