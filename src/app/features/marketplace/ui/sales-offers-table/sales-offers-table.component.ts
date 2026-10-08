import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericPagination,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { SalesSummaryOffer } from '../../data-access/sales-summary.models';

/**
 * Presentational table of the units sold and coins spent per offer. It shows the
 * page it is given and a pager (hidden when everything fits one page); the
 * container owns the page.
 */
@Component({
  selector: 'app-sales-offers-table',
  imports: [GenericPagination, GenericTable, TPipe],
  template: `
    <section class="offers" aria-labelledby="sales-offers-title">
      <h2 id="sales-offers-title">{{ 'salesSummary.offers.title' | t }}</h2>
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [pageSize]="pageSize()"
        [emptyMessage]="'salesSummary.offers.empty' | t"
      />
      @if (total() > pageSize()) {
        <generic-pagination
          [total]="total()"
          [page]="page()"
          [pageSize]="pageSize()"
          [pageSizeOptions]="noPageSizeChoices"
          [noun]="'salesSummary.offers.pager.noun' | t"
          [navLabel]="'salesSummary.offers.pager.nav' | t"
          [showingLabel]="'salesSummary.offers.pager.showing' | t"
          [ofLabel]="'salesSummary.offers.pager.of' | t"
          [previousLabel]="'salesSummary.offers.pager.previous' | t"
          [nextLabel]="'salesSummary.offers.pager.next' | t"
          [pageLabel]="'salesSummary.offers.pager.page' | t"
          (pageChange)="pageChange.emit($event)"
        />
      }
    </section>
  `,
  styleUrl: './sales-offers-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesOffersTableComponent {
  private readonly i18n = inject(I18nPort);

  /** The offers of the current page only. */
  readonly offers = input.required<readonly SalesSummaryOffer[]>();
  /** How many offers there are in all pages. */
  readonly total = input.required<number>();
  /** Zero-based current page. */
  readonly page = input(0);
  readonly pageSize = input.required<number>();
  readonly pageChange = output<number>();

  readonly noPageSizeChoices: number[] = [];

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'offer', header: this.i18n.t('salesSummary.offers.offer') },
      { key: 'unitsSold', header: this.i18n.t('salesSummary.offers.unitsSold'), align: 'right' },
      { key: 'coinsSpent', header: this.i18n.t('salesSummary.offers.coinsSpent'), align: 'right' },
    ];
  });

  readonly rows = computed<GenericTableRow[]>(() => {
    const format = new Intl.NumberFormat(this.i18n.lang());
    return this.offers().map(offer => ({
      offer: offer.offerName ?? this.i18n.t('salesSummary.offers.unnamed', { id: offer.offerId }),
      unitsSold: format.format(offer.unitsSold),
      coinsSpent: format.format(offer.coinsSpent),
    }));
  });
}
