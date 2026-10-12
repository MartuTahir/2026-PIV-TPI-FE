import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericCard, GenericTable, GenericTableColumn, GenericTableRow } from '@2026-p4-fe/ui';

import { statementText } from '../../data-access/statement-code';
import { THEORY_ITEM_TYPE_LABELS, TheoryItemSummary } from '../../data-access/theory-bank.models';

/**
 * Rows the table lays out on a single screen: the largest page the backend
 * serves, so the table never paginates on its own (HU58 CA2).
 */
const ROWS_PER_SCREEN = 50;

/**
 * Formats an ISO instant as a local `dd/mm/yyyy hh:mm` date.
 * @param iso the instant sent by the backend, always UTC
 * @returns the formatted date, or the raw value when it cannot be parsed
 */
export const formatBankDate = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Describes in how many quizzes a question was copied (HU50).
 * @param count the quizzes that hold a copy of the question
 * @returns the text of the usage column
 */
export const formatUsage = (count: number): string => {
  if (count <= 0) {
    return 'Sin usar';
  }
  return `Usada en ${count} ${count === 1 ? 'cuestionario' : 'cuestionarios'}`;
};

/**
 * Maps bank questions to table rows.
 * @param items the questions to show
 * @returns one row per question
 */
export const toBankRows = (items: readonly TheoryItemSummary[]): GenericTableRow[] =>
  items.map(item => ({
    itemId: item.itemId,
    statement: statementText(item.statement),
    type: THEORY_ITEM_TYPE_LABELS[item.type] ?? item.type,
    version: `v${item.versionNumber} de ${item.totalVersions}`,
    usage: formatUsage(item.usedInContents),
    createdAt: formatBankDate(item.createdAt),
  }));

/**
 * Table of the professor's theory bank. Presentational: it receives one page of
 * questions already loaded and only lays them out. Paging, filtering and
 * ordering happen on the server, so the table neither searches nor sorts: it
 * would only reach the rows of the current page.
 */
@Component({
  selector: 'app-theory-bank-table',
  imports: [GenericCard, GenericTable],
  template: `
    <generic-card padding="none">
      <generic-table
        [columns]="columns"
        [rows]="rows()"
        [searchable]="false"
        [pageSize]="rowsPerScreen"
        emptyMessage="No hay preguntas en esta página."
        (rowClick)="onRowClick($event)"
      />
    </generic-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryBankTableComponent {
  /** Questions of the current page, in the order the backend sent them. */
  readonly items = input.required<readonly TheoryItemSummary[]>();

  /** Emitted when a question row is clicked. */
  readonly rowClick = output<GenericTableRow>();

  /** Rows the table lays out before it would paginate on its own. */
  readonly rowsPerScreen = ROWS_PER_SCREEN;

  /** Columns of the bank table, without client-side sorting. */
  readonly columns: GenericTableColumn[] = [
    { key: 'itemId', header: '#', align: 'right', width: '72px' },
    { key: 'statement', header: 'Enunciado' },
    { key: 'type', header: 'Tipo', width: '200px' },
    { key: 'version', header: 'Versión', align: 'center', width: '110px' },
    { key: 'usage', header: 'Uso', width: '200px' },
    { key: 'createdAt', header: 'Última edición', width: '180px' },
  ];

  /** Questions flattened into table rows. */
  readonly rows = computed(() => toBankRows(this.items()));

  /** Handles row click and forwards the clicked question row. */
  onRowClick(row: GenericTableRow): void {
    this.rowClick.emit(row);
  }
}
