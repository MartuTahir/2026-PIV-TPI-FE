import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericTable, GenericTableColumn, GenericTableRow } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../core/i18n';

import { SqlCell } from '../../data-access/sql-attempt.models';
import { SqlRowMark } from '../../data-access/sql-result-diff';

/** Key of the column that says, in words, how a row compares to the other result. */
const MARK_KEY = '__mark';

/** Rows per page of a result; a trial run returns up to 200. */
const RESULT_PAGE_SIZE = 25;

/**
 * Read-only table of the result of a script. It is the kit table over data
 * the server returned: the columns are positional (`c0`, `c1`…) because a
 * result may repeat a column name, and a `NULL` is spelled out. With `marks`
 * a first column states in words whether each row matches the other result,
 * so a difference is never conveyed by color alone.
 */
@Component({
  selector: 'app-sql-result-table',
  imports: [GenericTable],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="scroll" role="region" tabindex="0" [attr.aria-label]="caption()">
      <generic-table
        [columns]="tableColumns()"
        [rows]="tableRows()"
        [caption]="caption()"
        [searchable]="false"
        [pageSize]="pageSize"
        [emptyMessage]="emptyText()"
        emptyCell="NULL"
      />
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      .scroll {
        max-width: 100%;
        max-height: 24rem;
        overflow: auto;
        border-radius: var(--radius-card);
      }

      .scroll:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 2px;
      }
    `,
  ],
})
export class SqlResultTableComponent {
  /** Names of the columns, in order. */
  readonly columns = input.required<readonly string[]>();

  /** Rows of values, in the order of the columns. */
  readonly rows = input.required<readonly (readonly SqlCell[])[]>();

  /** Accessible name of the table. */
  readonly caption = input.required<string>();

  /** Text shown when there are no rows. */
  readonly emptyText = input('');

  /** How each row compares to the other result; none leaves the marks column out. */
  readonly marks = input<readonly SqlRowMark[] | null>(null);

  protected readonly pageSize = RESULT_PAGE_SIZE;

  private readonly i18n = inject(I18nPort);

  protected readonly tableColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const columns = this.columns().map((name, index): GenericTableColumn => ({
      key: `c${index}`,
      header: name,
    }));
    return this.marks()
      ? [{ key: MARK_KEY, header: this.i18n.t('sqlAttempt.table.rowState') }, ...columns]
      : columns;
  });

  protected readonly tableRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const marks = this.marks();
    return this.rows().map((row, rowIndex) => {
      const record: GenericTableRow = {};
      if (marks) {
        record[MARK_KEY] = this.i18n.t(`sqlAttempt.table.mark.${marks[rowIndex] ?? 'match'}`);
      }
      row.forEach((cell, index) => (record[`c${index}`] = cell));
      return record;
    });
  });
}
