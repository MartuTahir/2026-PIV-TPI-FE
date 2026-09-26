import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  GenericEmptyState,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { IngestedEvent } from '../../data-access/ingestion-event.model';

const COLUMNS: GenericTableColumn[] = [
  { key: 'receivedAt', header: 'Recibido', sortable: true },
  { key: 'sourceTeam', header: 'Tema', sortable: true, filterable: true },
  { key: 'topic', header: 'Topic', sortable: true, filterable: true },
  { key: 'eventType', header: 'Tipo', sortable: true, filterable: true },
  { key: 'producer', header: 'Productor', sortable: true },
  { key: 'occurredAt', header: 'Ocurrido', sortable: true },
  { key: 'eventId', header: 'Event ID' },
];

/**
 * Presentational, sortable/filterable table of the latest ingested events
 * (S7, HU08). Timestamps stay in ISO-8601 so they sort chronologically.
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
  readonly events = input.required<IngestedEvent[]>();

  readonly columns = COLUMNS;

  readonly rows = computed<GenericTableRow[]>(() =>
    this.events().map(event => ({
      receivedAt: event.receivedAt,
      sourceTeam: event.sourceTeam,
      topic: event.topic,
      eventType: event.eventType,
      producer: event.producer,
      occurredAt: event.occurredAt,
      eventId: event.eventId,
    })),
  );
}
