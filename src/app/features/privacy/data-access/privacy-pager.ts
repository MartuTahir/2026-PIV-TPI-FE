import { Injectable, computed, inject } from '@angular/core';

import type { GenericTablePaginationLabels } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../core/i18n';

/**
 * The texts of every pager of the privacy screens, in the language of the person: the ones of
 * `GenericTable` (`[paginationLabels]`) and the hidden range it announces (`[rangeLabel]`). Without
 * them the kit speaks Spanish in English and Portuguese.
 */
@Injectable({ providedIn: 'root' })
export class PrivacyPager {
  private readonly i18n = inject(I18nPort);

  /** Rows per page the person can pick, the same in every list. */
  readonly sizes: number[] = [8, 16, 32];

  readonly labels = computed<GenericTablePaginationLabels>(() => {
    this.i18n.lang();
    return {
      noun: this.i18n.t('privacy.pagination.noun'),
      showingLabel: this.i18n.t('common.pagination.showing'),
      ofLabel: this.i18n.t('common.pagination.of'),
      pageSizeLabel: this.i18n.t('common.pagination.pageSize'),
      navLabel: this.i18n.t('common.pagination.nav'),
      previousLabel: this.i18n.t('common.pagination.previous'),
      nextLabel: this.i18n.t('common.pagination.next'),
      pageLabel: this.i18n.t('common.pagination.page'),
    };
  });

  readonly search = computed(() => {
    this.i18n.lang();
    return this.i18n.t('privacy.table.search');
  });

  readonly actionsHeader = computed(() => {
    this.i18n.lang();
    return this.i18n.t('privacy.table.actions');
  });

  readonly range = computed(() => {
    const labels = this.labels();
    return (range: { from: number; to: number; total: number }): string =>
      `${labels.showingLabel} ${range.from}–${range.to} ${labels.ofLabel} ${range.total} ${labels.noun}`;
  });
}
