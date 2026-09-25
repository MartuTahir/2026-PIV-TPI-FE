import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericCard, GenericTable, GenericTableColumn, GenericTableRow } from '@2026-p4-fe/ui';

import { THEORY_ITEM_TYPE_LABELS, TheoryItem } from '../../data-access/theory-bank.models';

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
 * Maps bank questions to table rows.
 * @param items the questions to show
 * @returns one row per question
 */
export const toBankRows = (items: readonly TheoryItem[]): GenericTableRow[] =>
  items.map(item => ({
    itemId: item.itemId,
    statement: item.statement,
    type: THEORY_ITEM_TYPE_LABELS[item.type] ?? item.type,
    version: `v${item.versionNumber} de ${item.totalVersions}`,
    createdAt: formatBankDate(item.createdAt),
  }));

/**
 * Table of the professor's theory bank. Presentational: it receives the
 * questions already loaded and only lays them out.
 */
@Component({
  selector: 'app-theory-bank-table',
  imports: [GenericCard, GenericTable],
  template: `
    <generic-card padding="none">
      <generic-table
        [columns]="columns"
        [rows]="rows()"
        [searchable]="true"
        searchPlaceholder="Buscar por enunciado..."
        [pageSize]="10"
        emptyMessage="Ninguna pregunta coincide con la búsqueda."
        (rowClick)="onRowClick($event)"
      />
    </generic-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryBankTableComponent {
  /** Questions to show. */
  readonly items = input.required<readonly TheoryItem[]>();

  /** Emitted when a question row is clicked. */
  readonly rowClick = output<GenericTableRow>();

  /** Columns of the bank table. */
  readonly columns: GenericTableColumn[] = [
    { key: 'itemId', header: '#', sortable: true, align: 'right', width: '72px' },
    { key: 'statement', header: 'Enunciado', sortable: true },
    { key: 'type', header: 'Tipo', sortable: true, width: '200px' },
    { key: 'version', header: 'Versión', sortable: true, align: 'center', width: '110px' },
    { key: 'createdAt', header: 'Última edición', sortable: true, width: '180px' },
  ];

  /** Questions flattened into table rows. */
  readonly rows = computed(() => toBankRows(this.items()));

  /** Handles row click and forwards the clicked question row. */
  onRowClick(row: GenericTableRow): void {
    this.rowClick.emit(row);
  }
}
