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
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { IngestedEvent } from '../../data-access/ingestion-event.model';

/**
 * Local-time format of the table timestamps. Largest unit first, so the
 * table's text sort is still chronological.
 */
export const EVENT_TIMESTAMP_FORMAT = 'yyyy-MM-dd HH:mm:ss';

// The source team is filtered by the page selector (server side), so the
// table does not offer a second, client-side filter for it.
const COLUMNS: GenericTableColumn[] = [
  { key: 'receivedAt', header: 'Recibido', sortable: true },
  { key: 'sourceTeam', header: 'Tema', sortable: true },
  { key: 'topic', header: 'Topic', sortable: true, filterable: true },
  { key: 'eventType', header: 'Tipo', sortable: true, filterable: true },
  { key: 'producer', header: 'Productor', sortable: true },
  { key: 'occurredAt', header: 'Ocurrido', sortable: true },
  { key: 'eventId', header: 'Event ID' },
];

/**
 * Presentational, sortable/filterable table of the latest ingested events
 * (S7, HU08). Timestamps are shown in local time as `yyyy-MM-dd HH:mm:ss`.
 */
@Component({
  selector: 'app-ingestion-events-table',
  standalone: true,
  imports: [GenericTable, GenericEmptyState],
  template: `
    @if (events().length === 0) {
      <generic-empty-state
        title="Sin eventos de ingesta"
        description="Todavía no se registró ningún evento para esta selección."
      />
    } @else {
      <generic-table
        [columns]="columns"
        [rows]="rows()"
        [searchable]="true"
        searchPlaceholder="Buscar por eventId, tipo o productor..."
        [pageSize]="10"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionEventsTableComponent {
  private readonly locale = inject(LOCALE_ID);

  readonly events = input.required<IngestedEvent[]>();

  readonly columns = COLUMNS;

  readonly rows = computed<GenericTableRow[]>(() =>
    this.events().map(event => ({
      receivedAt: formatDate(event.receivedAt, EVENT_TIMESTAMP_FORMAT, this.locale),
      sourceTeam: event.sourceTeam,
      topic: event.topic,
      eventType: event.eventType,
      producer: event.producer,
      occurredAt: formatDate(event.occurredAt, EVENT_TIMESTAMP_FORMAT, this.locale),
      eventId: event.eventId,
    })),
  );
}
