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

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { IngestedEvent } from '../../data-access/ingestion-event.model';
import { eventLabel } from '../../data-access/ingestion-labels';

/**
 * Local-time format of the table timestamps. Largest unit first, so the
 * table's text sort is still chronological.
 */
export const EVENT_TIMESTAMP_FORMAT = 'yyyy-MM-dd HH:mm:ss';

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
        [title]="'admin.backoffice.ingestion.table.emptyTitle' | t"
        [description]="'admin.backoffice.ingestion.table.emptyDescription' | t"
      />
    } @else {
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [searchable]="false"
        [pageSize]="pageSize"
        [caption]="'admin.backoffice.ingestion.eventsCaption' | t"
        [emptyMessage]="'admin.backoffice.ingestion.table.emptyDescription' | t"
      >
        <ng-template genericTableCell="eventType" let-row>
          <span class="cell-title">{{ row.eventType }}</span>
        </ng-template>
      </generic-table>
    }
  `,
  styleUrl: './ingestion-events-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionEventsTableComponent {
  private readonly locale = inject(LOCALE_ID);
  private readonly i18n = inject(I18nPort);

  readonly events = input.required<IngestedEvent[]>();
  readonly sourceTeam = input<string>('');
  // The table shows the events of one source (the page opens it from that source's
  // card), so neither the source team nor the producer, its longer name, is a column.
  readonly columns = computed<GenericTableColumn[]>(() => [
    {
      key: 'eventType',
      header: this.i18n.t('admin.backoffice.ingestion.table.eventType'),
      sortable: true,
    },
    {
      key: 'receivedAt',
      header: this.i18n.t('admin.backoffice.ingestion.table.receivedAt'),
      sortable: true,
    },
  ]);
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
