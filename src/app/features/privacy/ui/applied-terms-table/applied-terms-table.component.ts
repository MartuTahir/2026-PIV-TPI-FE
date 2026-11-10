import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericTable, type GenericTableColumn, type GenericTableRow } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import type { Term } from '../../data-access/privacy.models';
import { PrivacyPager } from '../../data-access/privacy-pager';
import { dataKeyName } from '../../data-access/data-keys';

/**
 * What happens to each data category with the terms of the institution: the table the person
 * reads before asking for an erasure, and the one an admin reads as the preview of an execution.
 */
@Component({
  selector: 'app-applied-terms-table',
  standalone: true,
  imports: [GenericTable],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-table
      [columns]="columns()"
      [rows]="rows()"
      [compact]="true"
      [pageSize]="8"
      [pageSizeOptions]="pager.sizes"
      [paginationLabels]="pager.labels()"
      [searchPlaceholder]="pager.search()"
      [rangeLabel]="pager.range()"
      [caption]="i18n.t('privacy.terms.caption')"
      [emptyMessage]="i18n.t('privacy.terms.empty')"
    />
  `,
})
export class AppliedTermsTableComponent {
  protected readonly pager = inject(PrivacyPager);
  protected readonly i18n = inject(I18nPort);

  readonly terms = input<readonly Term[] | undefined>();

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'data', header: this.i18n.t('privacy.terms.data'), priority: 'primary', width: '30%' },
      {
        key: 'category',
        header: this.i18n.t('privacy.terms.category'),
        priority: 'primary',
        width: '28%',
      },
      { key: 'action', header: this.i18n.t('privacy.terms.action'), width: '24%' },
      { key: 'term', header: this.i18n.t('privacy.terms.term'), minWidth: '8rem' },
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.terms() ?? []).map(term => {
      const category = String(term.category ?? '');
      const action = String(term.action ?? '');
      const days = term.termDays;
      return {
        id: term.dataKey,
        data: dataKeyName(this.i18n, term.dataKey),
        category: category ? this.i18n.t(`privacy.categories.${category}.name`) : '',
        action: action ? this.i18n.t(`privacy.actions.${action}`) : '',
        term:
          days === null || days === undefined
            ? this.i18n.t('privacy.terms.noLimit')
            : days === 0
              ? this.i18n.t('privacy.terms.immediate')
              : days >= 365 && days % 365 === 0
                ? this.i18n.t(days === 365 ? 'privacy.terms.yearOne' : 'privacy.terms.years', {
                    years: days / 365,
                  })
                : this.i18n.t(days === 1 ? 'privacy.terms.dayOne' : 'privacy.terms.days', { days }),
      };
    });
  });
}
