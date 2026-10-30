import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericTable, GenericTableColumn, GenericTableRow } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { salesNumberFormat } from '../../data-access/sales-summary.format';
import { SalesSummaryFailure } from '../../data-access/sales-summary.models';

/**
 * Presentational table of failed orders by reason, with the note that orders
 * rejected at creation for lack of stock are not recorded and so are absent.
 */
@Component({
  selector: 'app-sales-failures-table',
  imports: [GenericTable, TPipe],
  template: `
    <section class="failures" aria-labelledby="sales-failures-title">
      <h4 id="sales-failures-title">{{ 'salesSummary.failures.title' | t }}</h4>
      <generic-table
        [caption]="'salesSummary.failures.title' | t"
        [columns]="columns()"
        [rows]="rows()"
        [searchable]="false"
        [emptyMessage]="'salesSummary.failures.empty' | t"
      />
      <p class="footnote">{{ 'salesSummary.footnote' | t }}</p>
    </section>
  `,
  styleUrl: './sales-failures-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesFailuresTableComponent {
  private readonly i18n = inject(I18nPort);

  readonly failures = input.required<readonly SalesSummaryFailure[]>();

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'reason', header: this.i18n.t('salesSummary.failures.reason') },
      { key: 'count', header: this.i18n.t('salesSummary.failures.count'), align: 'right' },
    ];
  });

  readonly rows = computed<GenericTableRow[]>(() => {
    const format = salesNumberFormat(this.i18n.lang());
    return this.failures().map(failure => ({
      reason: this.reasonLabel(failure.reason),
      count: format.format(failure.count),
    }));
  });

  /** Translated reason; a reason the dictionary does not know yet is shown as sent. */
  private reasonLabel(reason: string): string {
    const key = `salesSummary.failures.reasons.${reason}`;
    return this.i18n.has(key) ? this.i18n.t(key) : reason;
  }
}
