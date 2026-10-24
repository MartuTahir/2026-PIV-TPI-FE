import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericPagination,
  GenericSearchField,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { offerDisplayName, salesNumberFormat } from '../../data-access/sales-summary.format';
import { SalesSummaryOffer } from '../../data-access/sales-summary.models';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/**
 * Presentational table of the units sold and coins spent per offer. It shows the
 * page it is given and a pager (hidden when everything fits one page); the
 * container owns the page.
 */
@Component({
  selector: 'app-sales-offers-table',
  imports: [
    AnnouncePaginationDirective,
    GenericPagination,
    GenericSearchField,
    GenericTable,
    TPipe,
  ],
  template: `
    <section class="offers" aria-labelledby="sales-offers-title">
      <h4 id="sales-offers-title">{{ 'salesSummary.offers.title' | t }}</h4>
      <generic-search-field
        class="search"
        [label]="'salesSummary.offers.search.label' | t"
        [placeholder]="'salesSummary.offers.search.placeholder' | t"
        [clearLabel]="'salesSummary.offers.search.clear' | t"
        [value]="search()"
        (valueChange)="searchChange.emit($event)"
      />
      <!-- GenericTable has no live region: the count tells how many offers the search left. -->
      <p class="tpi-sr-only" role="status">{{ countLabel() }}</p>
      <generic-table
        [caption]="'salesSummary.offers.title' | t"
        [columns]="columns()"
        [rows]="rows()"
        [pageSize]="pageSize()"
        [searchable]="false"
        [emptyMessage]="emptyMessage()"
      />
      @if (total() > pageSize()) {
        <generic-pagination
          appAnnouncePagination
          [total]="total()"
          [page]="page()"
          [pageSize]="pageSize()"
          [pageSizeOptions]="noPageSizeChoices"
          [noun]="'salesSummary.offers.pager.noun' | t"
          [navLabel]="'common.pagination.nav' | t"
          [showingLabel]="'common.pagination.showing' | t"
          [ofLabel]="'common.pagination.of' | t"
          [previousLabel]="'common.pagination.previous' | t"
          [nextLabel]="'common.pagination.next' | t"
          [pageLabel]="'common.pagination.page' | t"
          [pageSizeLabel]="'common.pagination.pageSize' | t"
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
  /** How many offers there are in all pages, after the search. */
  readonly total = input.required<number>();
  /** Zero-based current page. */
  readonly page = input(0);
  readonly pageSize = input.required<number>();
  readonly pageChange = output<number>();
  /** Search term typed by the user; the container filters all offers with it. */
  readonly search = input('');
  readonly searchChange = output<string>();

  /** A search with no results is not the same as a period without sales. */
  readonly emptyMessage = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.search().trim() ? 'salesSummary.offers.noMatch' : 'salesSummary.offers.empty',
    );
  });

  readonly countLabel = computed(() => {
    this.i18n.lang();
    const count = this.total();
    return count === 1
      ? this.i18n.t('salesSummary.offers.countOne')
      : this.i18n.t('salesSummary.offers.countMany', { count });
  });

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
    const format = salesNumberFormat(this.i18n.lang());
    return this.offers().map(offer => ({
      offer:
        offer.offerName === null
          ? this.i18n.t('salesSummary.offers.unnamed')
          : offerDisplayName(this.i18n, offer.offerName),
      unitsSold: format.format(offer.unitsSold),
      coinsSpent: format.format(offer.coinsSpent),
    }));
  });
}
