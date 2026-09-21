import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  GenericEmptyState,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { IngestionEvent } from '../../data-access/ingestion-event.model';

const COLUMNS: GenericTableColumn[] = [
  { key: 'eventId', header: 'Event ID', sortable: true },
  { key: 'eventType', header: 'Tipo', sortable: true, filterable: true },
  { key: 'sourceTopic', header: 'Topic', sortable: true, filterable: true },
  { key: 'consumer', header: 'Consumer', sortable: true },
  { key: 'status', header: 'Estado', sortable: true, filterable: true },
  { key: 'receivedAt', header: 'Recibido', sortable: true },
  { key: 'dlqReason', header: 'Motivo DLT' },
];

/**
 * Presentational, sortable/filterable table of ingestion events. Reused for
 * both the full event list and the Dead Letter Topic-only view (Slice 6);
 * the caller decides which subset of `events` to pass in.
 */
@Component({
  selector: 'app-ingestion-events-table',
  standalone: true,
  imports: [GenericTable, GenericEmptyState],
  template: `
    @if (events().length === 0) {
      <generic-empty-state [title]="emptyTitle()" [description]="emptyDescription()" />
    } @else {
      <generic-table
        [columns]="columns"
        [rows]="rows()"
        [searchable]="true"
        searchPlaceholder="Buscar por eventId, tipo o consumer..."
        [pageSize]="10"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionEventsTableComponent {
  readonly events = input.required<IngestionEvent[]>();
  readonly emptyTitle = input('Sin eventos');
  readonly emptyDescription = input('No hay eventos de ingesta para mostrar todavía.');

  readonly columns = COLUMNS;

  readonly rows = computed<GenericTableRow[]>(() =>
    this.events().map(event => ({
      eventId: event.eventId,
      eventType: event.eventType,
      sourceTopic: event.sourceTopic,
      consumer: event.consumer,
      status: event.status,
      receivedAt: event.receivedAt,
      dlqReason: event.dlqReason ?? '',
    })),
  );
}
