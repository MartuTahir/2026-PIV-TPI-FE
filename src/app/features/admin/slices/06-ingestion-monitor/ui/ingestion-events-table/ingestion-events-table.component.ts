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
  GenericBadge,
  GenericEmptyState,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { IngestedEvent, eventScope } from '../../data-access/ingestion-event.model';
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
 * Each event says where it applies (HU21, S3-19): "Plataforma / Global" without a course, or the
 * course name, which the page resolves and passes in `courseNames`. The column only appears once
 * some event carries a known scope, so an older backend leaves the table as it was.
 *
 * Timestamps are displayed in local time as `yyyy-MM-dd HH:mm:ss`.
 * Conforms strictly to backend contract (IngestedEventDto without inferred status).
 */
@Component({
  selector: 'app-ingestion-events-table',
  standalone: true,
  imports: [GenericBadge, GenericEmptyState, GenericTable, GenericTableCell, TPipe],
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
          [columns]="columns()"
          [rows]="rows()"
          [searchable]="false"
          [pageSize]="pageSize"
          [caption]="'admin.backoffice.ingestion.eventsCaption' | t"
        >
          <ng-template genericTableCell="eventType" let-row>
            <span class="cell-title">{{ row.eventType }}</span>
          </ng-template>
          <!-- Text in every case, never colour alone. -->
          <ng-template genericTableCell="scope" let-row>
            @switch (row.scopeKind) {
              @case ('PLATFORM') {
                <generic-badge tone="neutral" size="sm">{{ row.scope }}</generic-badge>
              }
              @case ('COURSE') {
                @if (row.courseHint) {
                  <!-- No readable name: the id goes to the tooltip, never into the cell. -->
                  <generic-badge
                    tone="neutral"
                    appearance="outline"
                    size="sm"
                    [explanation]="row.courseHint"
                  >
                    {{ row.scope }}
                  </generic-badge>
                } @else {
                  <span class="cell-course">{{ row.scope }}</span>
                }
              }
              @default {
                <span aria-hidden="true">—</span>
                <span class="tpi-sr-only">{{ 'admin.backoffice.ingestion.scopeUnknown' | t }}</span>
              }
            }
          </ng-template>
        </generic-table>
      </div>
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
  /** Names of the courses known so far, keyed by course id (from `CourseLookupService`). */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  // Reads the language first: `t()` alone tracks no signal, so the headers would keep the old one.
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const columns: GenericTableColumn[] = [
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
    // Where the event applies (HU21): only once some event says it, never a column of blanks.
    if (this.events().some(event => eventScope(event) !== null)) {
      columns.push({
        key: 'scope',
        header: this.i18n.t('admin.backoffice.ingestion.colScope'),
        sortable: true,
        // Context of the event, not what identifies it: it may hide in a compact table.
        priority: 'secondary',
      });
    }
    return columns;
  });

  readonly pageSize = EVENTS_PAGE_SIZE;

  // Reads the language too: the scope cells are translated text.
  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const courseNames = this.courseNames();
    return this.events().map(event => ({
      ...this.scopeCells(event, courseNames),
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
    }));
  });

  /**
   * Scope cells of one event. `scope` is the text shown, so the column sorts by what is read;
   * `scopeKind` is empty when the scope is missing or unknown, and `courseHint` holds the course id
   * for the tooltip only when the course has no readable name.
   */
  private scopeCells(
    event: IngestedEvent,
    courseNames: ReadonlyMap<string, string>,
  ): GenericTableRow {
    const kind = eventScope(event);
    const courseId = kind === 'COURSE' ? (event.courseId ?? '').trim() : '';
    const courseName = courseId === '' ? undefined : courseNames.get(courseId);
    let label = '';
    if (kind === 'PLATFORM') {
      label = this.i18n.t('admin.backoffice.ingestion.scopePlatform');
    } else if (kind === 'COURSE') {
      label = courseName ?? this.i18n.t('admin.courseCatalog.unnamed');
    }
    return {
      scope: label,
      scopeKind: kind ?? '',
      courseId: courseId === '' ? null : courseId,
      courseHint:
        courseId !== '' && courseName === undefined
          ? this.i18n.t('admin.backoffice.ingestion.courseIdHint', { id: courseId })
          : '',
    };
  }
}
