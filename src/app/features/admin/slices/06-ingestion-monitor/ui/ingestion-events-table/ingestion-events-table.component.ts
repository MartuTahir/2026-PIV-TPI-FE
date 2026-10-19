import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
} from '@angular/core';
import { formatDate } from '@angular/common';

import {
  GenericEmptyState,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';

import { IngestedEvent } from '../../data-access/ingestion-event.model';
import { eventLabel } from '../../data-access/ingestion-labels';

/**
 * Local-time format of the table timestamps. Largest unit first, so the
 * table's text sort is still chronological.
 */
export const EVENT_TIMESTAMP_FORMAT = 'yyyy-MM-dd HH:mm:ss';

// The table shows the events of one source (the page opens it from that source's
// card), so neither the source team nor the producer, its longer name, is a column.
const COLUMNS: GenericTableColumn[] = [
  { key: 'eventType', header: 'Evento', sortable: true },
  { key: 'receivedAt', header: 'Fecha de Registro', sortable: true },
];

/** Rows per page: fixed at 10 rows. */
export const EVENTS_PAGE_SIZE = 10;

/**
 * Presentational, sortable/filterable table of the latest ingested events
 * (S7, HU08). Timestamps are shown in local time as `yyyy-MM-dd HH:mm:ss`.
 */
@Component({
  selector: 'app-ingestion-events-table',
  imports: [GenericEmptyState, GenericTable, GenericTableCell, TPipe],
  template: `
    @if (events().length === 0) {
      <generic-empty-state
        [title]="'Sin eventos de ingesta'"
        description="Todavía no se registró ningún evento para esta selección."
      />
    } @else {
      <generic-table
        [columns]="columns"
        [rows]="rows()"
        [searchable]="false"
        [pageSize]="pageSize"
        [caption]="'admin.backoffice.ingestion.eventsCaption' | t"
      >
        <ng-template genericTableCell="eventType" let-row>
          <span class="cell-title">{{ row.eventType }}</span>
        </ng-template>
      </generic-table>
    }
  `,
  styles: `
    /* Same compact table as the audit screen: one-line rows of a fixed height, and the table
       always holds a full page (header + 10 rows) so the pagination never moves between pages.
       'table' in the td selector matches the kit's 'table.tpi-data td' so this padding wins. */
    :host {
      --events-row-height: 2.75rem;
    }
    :host ::ng-deep table td {
      padding-block: 0.375rem;
    }
    :host ::ng-deep table tr {
      height: var(--events-row-height);
    }
    :host ::ng-deep .tpi-table-wrap {
      min-height: calc(11 * var(--events-row-height) + 2px);
    }
    .cell-title {
      font-weight: 600;
      white-space: nowrap;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionEventsTableComponent {
  private readonly locale = inject(LOCALE_ID);

  readonly events = input.required<IngestedEvent[]>();
  readonly sourceTeam = input<string>('');
  readonly columns = COLUMNS;
  readonly pageSize = EVENTS_PAGE_SIZE;

  readonly rows = computed<GenericTableRow[]>(() =>
    this.events().map(event => ({
      receivedAt: formatDate(event.receivedAt, EVENT_TIMESTAMP_FORMAT, this.locale),
      sourceTeam: event.sourceTeam,
      topic: event.topic,
      // The table sorts by this value, so the column sorts by what is shown.
      eventType: eventLabel(event.eventType),
      eventTypeCode: event.eventType,
      producer: event.producer,
      occurredAt: formatDate(event.occurredAt, EVENT_TIMESTAMP_FORMAT, this.locale),
      eventId: event.eventId,
    })),
  );
}
