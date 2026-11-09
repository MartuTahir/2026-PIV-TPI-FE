import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericTable, type GenericTableColumn, type GenericTableRow } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import type { AppliedTerm, Term } from '../../data-access/privacy.models';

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
      [caption]="i18n.t('privacy.terms.caption')"
      [emptyMessage]="i18n.t('privacy.terms.empty')"
    />
  `,
})
export class AppliedTermsTableComponent {
  protected readonly i18n = inject(I18nPort);

  readonly terms = input<readonly (Term | AppliedTerm)[] | undefined>();

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'data', header: this.i18n.t('privacy.terms.data'), priority: 'primary' },
      { key: 'category', header: this.i18n.t('privacy.terms.category'), priority: 'primary' },
      { key: 'action', header: this.i18n.t('privacy.terms.action') },
      { key: 'term', header: this.i18n.t('privacy.terms.term') },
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
        data: this.i18n.t(`privacy.dataKeys.${term.dataKey}`),
        category: category ? this.i18n.t(`privacy.categories.${category}.name`) : '',
        action: action ? this.i18n.t(`privacy.actions.${action}`) : '',
        term:
          days === null || days === undefined
            ? this.i18n.t('privacy.terms.noLimit')
            : days === 0
              ? this.i18n.t('privacy.terms.immediate')
              : this.i18n.t('privacy.terms.days', { days }),
      };
    });
  });
}
