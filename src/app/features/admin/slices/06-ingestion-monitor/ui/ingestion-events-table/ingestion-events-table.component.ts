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
  { key: 'eventType', header: 'Evento', sortable: true },
  { key: 'producer', header: 'Productor', sortable: true },
  { key: 'eventId', header: 'eventId' },
];

/** Characters of the eventId shown in the table; the full id goes in the tooltip. */
const EVENT_ID_PREVIEW_LENGTH = 8;

/**
 * Presentational, sortable/filterable table of the latest ingested events
 * (S7, HU08). Timestamps are shown in local time as `yyyy-MM-dd HH:mm:ss`.
 */
@Component({
  selector: 'app-ingestion-events-table',
  standalone: true,
  imports: [GenericEmptyState, GenericTable, GenericTableCell],
  template: `
    @if (events().length === 0) {
      <generic-empty-state
        title="Sin eventos de ingesta"
        description="Todavía no se registró ningún evento para esta selección."
      />
    } @else {
      <generic-table [columns]="columns" [rows]="rows()" [searchable]="false" [pageSize]="10">
        <ng-template genericTableCell="eventType" let-row>
          <div class="cell-title">{{ row.eventType }}</div>
          <div class="cell-sub">{{ row.topic }}</div>
        </ng-template>
        <ng-template genericTableCell="eventId" let-row>
          <span class="mono-id" [attr.title]="row.eventId">{{ shortId(row.eventId) }}</span>
        </ng-template>
      </generic-table>
    }
  `,
  styles: `
    .cell-title {
      font-weight: 600;
    }
    .cell-sub {
      margin-top: 0.125rem;
      font-size: 0.8125rem;
      color: var(--tpi-text-secondary);
    }
    .mono-id {
      font-family: ui-monospace, monospace;
      font-size: 0.8125rem;
      color: var(--tpi-text-secondary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionEventsTableComponent {
  private readonly locale = inject(LOCALE_ID);

  readonly events = input.required<IngestedEvent[]>();

  readonly columns = COLUMNS;
  protected readonly shortId = (id: unknown): string =>
    `${String(id).slice(0, EVENT_ID_PREVIEW_LENGTH)}…`;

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
