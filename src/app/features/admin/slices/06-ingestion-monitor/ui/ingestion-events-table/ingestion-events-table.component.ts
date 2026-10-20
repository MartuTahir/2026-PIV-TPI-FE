import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { formatDate } from '@angular/common';

import {
  GenericBadge,
  GenericButton,
  GenericEmptyState,
  GenericFilterChips,
  GenericFilterChipOption,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';

import {
  IngestedEvent,
  eventStatusLabel,
  eventStatusTone,
  resolveEventStatus,
} from '../../data-access/ingestion-event.model';
import { eventLabel } from '../../data-access/ingestion-labels';

/**
 * Local-time format of the table timestamps. Largest unit first, so the
 * table's text sort is still chronological.
 */
export const EVENT_TIMESTAMP_FORMAT = 'yyyy-MM-dd HH:mm:ss';

/** Available options for event status filtering (Taiga #11108). */
export const STATUS_FILTER_OPTIONS: GenericFilterChipOption[] = [
  { value: 'PROCESSED', label: 'Procesados' },
  { value: 'DUPLICATE', label: 'Duplicados' },
  { value: 'DEAD_LETTER', label: 'Con error' },
];

/** Columns for the ingested events table (S7, HU08, Taiga #11108). */
const COLUMNS: GenericTableColumn[] = [
  { key: 'eventType', header: 'Evento', sortable: true },
  { key: 'status', header: 'Estado', sortable: true },
  { key: 'receivedAt', header: 'Fecha de Registro', sortable: true },
];

/** Rows per page: fixed at 10 rows. */
export const EVENTS_PAGE_SIZE = 10;

/**
 * Presentational, sortable/filterable table of the latest ingested events
 * (S7, HU08, Taiga #11108).
 *
 * Includes filter chips by status (Procesado, Duplicado, Con error), status badges,
 * and timestamps displayed in local time as `yyyy-MM-dd HH:mm:ss`.
 */
@Component({
  selector: 'app-ingestion-events-table',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericEmptyState,
    GenericFilterChips,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  template: `
    @if (events().length === 0) {
      <generic-empty-state
        [title]="'Sin eventos de ingesta'"
        description="Todavía no se registró ningún evento para esta selección."
      />
    } @else {
      <div class="events-table-wrapper">
        <div class="filter-toolbar">
          <generic-filter-chips
            label="Estado"
            [multiple]="true"
            [options]="statusOptions"
            [value]="selectedStatuses()"
            (valueChange)="onStatusChange($event)"
          />
          @if (hasFilters()) {
            <generic-button variant="ghost" size="sm" (click)="clearFilters()">
              Limpiar filtros
            </generic-button>
          }
        </div>

        @if (filteredEvents().length === 0) {
          <generic-empty-state
            title="Sin resultados para los filtros seleccionados"
            description="Probá cambiando o limpiando los filtros de estado aplicados."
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
            <ng-template genericTableCell="status" let-row>
              <generic-badge [tone]="row.statusTone" size="sm">
                {{ row.statusLabel }}
              </generic-badge>
            </ng-template>
          </generic-table>
        }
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
    .filter-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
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

  /** Active filter chips for event status (PROCESSED, DUPLICATE, DEAD_LETTER). */
  readonly selectedStatuses = signal<string[]>([]);
  readonly statusOptions = STATUS_FILTER_OPTIONS;
  readonly hasFilters = computed(() => this.selectedStatuses().length > 0);

  /** Updates the active status filter. */
  onStatusChange(statuses: string[]): void {
    this.selectedStatuses.set(statuses);
  }

  /** Clears all applied status filters. */
  clearFilters(): void {
    this.selectedStatuses.set([]);
  }

  /** Filtered subset of events matching the active status chips. */
  readonly filteredEvents = computed(() => {
    const list = this.events();
    const statuses = this.selectedStatuses();
    if (statuses.length === 0) {
      return list;
    }
    return list.filter(event => statuses.includes(resolveEventStatus(event)));
  });

  readonly rows = computed<GenericTableRow[]>(() =>
    this.filteredEvents().map(event => {
      const status = resolveEventStatus(event);
      return {
        receivedAt: formatDate(event.receivedAt, EVENT_TIMESTAMP_FORMAT, this.locale),
        sourceTeam: event.sourceTeam,
        topic: event.topic,
        // The table sorts by this value, so the column sorts by what is shown.
        eventType: eventLabel(event.eventType),
        eventTypeCode: event.eventType,
        producer: event.producer,
        occurredAt: formatDate(event.occurredAt, EVENT_TIMESTAMP_FORMAT, this.locale),
        eventId: event.eventId,
        status,
        statusLabel: eventStatusLabel(status),
        statusTone: eventStatusTone(status),
        errorMessage: event.errorMessage ?? null,
        entityId: event.entityId ?? null,
      };
    }),
  );
}
