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
 * Presentational, sortable table of the latest ingested events
 * (S7, HU08). Taiga #11108 status filtering awaits an event-level API status.
 *
 * Timestamps are displayed in local time as `yyyy-MM-dd HH:mm:ss`.
 * Conforms strictly to backend contract (IngestedEventDto without inferred status).
 */
@Component({
  selector: 'app-ingestion-events-table',
  standalone: true,
  imports: [GenericEmptyState, GenericTable, GenericTableCell, TPipe],
  template: `
    @if (events().length === 0) {
      <generic-empty-state
        [attr.title]="'admin.backoffice.ingestion.noEventsTitle' | t"
        [title]="'admin.backoffice.ingestion.noEventsTitle' | t"
        [description]="'admin.backoffice.ingestion.noEventsDescription' | t"
      />
    } @else {
      <div class="events-table-wrapper">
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
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      --events-row-height: 2.75rem;
    }
    .events-table-wrapper {
      display: grid;
      gap: 1rem;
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
  private readonly i18n = inject(I18nPort);

  readonly events = input.required<IngestedEvent[]>();
  readonly sourceTeam = input<string>('');

  get columns(): GenericTableColumn[] {
    return [
      {
        key: 'eventType',
        header: this.i18n.t('admin.backoffice.ingestion.colEvent'),
        sortable: true,
      },
      {
        key: 'receivedAt',
        header: this.i18n.t('admin.backoffice.ingestion.colRegisteredDate'),
        sortable: true,
      },
    ];
  }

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
      errorMessage: event.errorMessage ?? null,
      entityId: event.entityId ?? null,
    })),
  );
}
