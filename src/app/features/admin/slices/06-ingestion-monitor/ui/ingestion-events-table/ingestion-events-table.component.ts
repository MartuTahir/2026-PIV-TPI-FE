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
  GenericTooltip,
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
  { key: 'receivedAt', header: 'Recibido', sortable: true },
  { key: 'eventType', header: 'Evento', sortable: true },
  { key: 'eventId', header: 'Identificador' },
];

/** Characters of the eventId shown in the table; the full id goes in the tooltip. */
const EVENT_ID_PREVIEW_LENGTH = 8;

/** Rows per page: 8 fit the screen under the summary cards without scrolling. */
export const EVENTS_PAGE_SIZE = 8;

/**
 * Presentational, sortable/filterable table of the latest ingested events
 * (S7, HU08). Timestamps are shown in local time as `yyyy-MM-dd HH:mm:ss`.
 */
@Component({
  selector: 'app-ingestion-events-table',
  standalone: true,
  imports: [GenericEmptyState, GenericTable, GenericTableCell, GenericTooltip, TPipe],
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
        <!-- The backend code and the Kafka topic are technical detail: a tooltip, not a second
             line. A focusable name opens it with the keyboard too, not only on hover. -->
        <ng-template genericTableCell="eventType" let-row>
          <!-- TODO(ui-kit#63): drop the manual aria-describedby once GenericTooltip describes the focused element and closes with Esc -->
          <generic-tooltip #codeTip [text]="technicalDetail(row)" position="top">
            <span
              class="cell-title"
              tabindex="0"
              [attr.aria-describedby]="codeTip.visible() ? codeTip.tooltipId : null"
            >
              {{ row.eventType }}
            </span>
          </generic-tooltip>
        </ng-template>
        <ng-template genericTableCell="eventId" let-row>
          <span class="mono-id" [attr.title]="row.eventId">{{ shortId(row.eventId) }}</span>
        </ng-template>
      </generic-table>
    }
  `,
  styles: `
    /* Same compact table as the audit screen: one-line rows of a fixed height, and the table
       always holds a full page (header + 8 rows) so the pagination never moves between pages.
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
      min-height: calc(9 * var(--events-row-height) + 2px);
    }
    .cell-title {
      font-weight: 600;
      white-space: nowrap;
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
  readonly pageSize = EVENTS_PAGE_SIZE;
  /** The backend code of the event type and its Kafka topic, for whoever coordinates with a team. */
  protected readonly technicalDetail = (row: GenericTableRow): string =>
    `Código: ${String(row['eventTypeCode'])} · Tópico: ${String(row['topic'])}`;

  protected readonly shortId = (id: unknown): string =>
    `${String(id).slice(0, EVENT_ID_PREVIEW_LENGTH)}…`;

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
