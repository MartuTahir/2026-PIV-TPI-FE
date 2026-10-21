import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';

import {
  GenericEmptyState,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTableAction,
  GenericButtonStyle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { SourceHealthStatus, SourceIngestionStats } from '../../data-access/ingestion-event.model';
import { DEFAULT_THRESHOLD_MINUTES } from '../freshness-header-badge/freshness-header-badge.component';
import {
  attentionRank,
  formatErrorRatio,
  SourceHealthBadgeComponent,
  sourceHealth,
} from '../source-health-badge/source-health-badge.component';
import { sourceLabel } from '../../data-access/ingestion-labels';

/** Human-readable event health status label for the "Ver eventos" action (Taiga #11108). */
export function sourceStatusLabel(health: SourceHealthStatus, i18n?: I18nPort): string {
  if (i18n) {
    switch (health) {
      case 'HEALTHY':
        return i18n.t('admin.backoffice.ingestion.statusHealthy');
      case 'DEGRADED':
        return i18n.t('admin.backoffice.ingestion.statusDegraded');
      case 'STALE':
        return i18n.t('admin.backoffice.ingestion.statusStale');
    }
  }
  switch (health) {
    case 'HEALTHY':
      return 'Saludable';
    case 'DEGRADED':
      return 'Con errores';
    case 'STALE':
      return 'Sin actividad';
  }
}

/** Stats of a single source enriched with its health, age and rates. */
export interface SourceSummaryCard {
  stats: SourceIngestionStats;
  /** Readable name of the source; its code stays the identifier. */
  name: string;
  health: SourceHealthStatus;
  /** Human-readable status string reflecting the current state of events (Taiga #11108). */
  statusLabel: string;
  /** How long ago the last event arrived, e.g. "hace 1 h 19 min"; "—" if it never published. */
  age: string;
  /** Events accepted in the last hour; `null` when the backend does not send it or it never published. */
  eventsLastHour: number | null;
  /** Cumulative error ratio, e.g. "20 %"; `null` when the backend does not send it or it never published. */
  errorRatio: string | null;
}

/**
 * True once the source sent something. A silent one keeps its rates hidden, so "0 % de errores"
 * never sits beside "Sin eventos".
 */
function published(stats: SourceIngestionStats): boolean {
  return stats.minutesSinceLastEvent !== null && stats.eventsProcessed + stats.deadLettered > 0;
}

/** Readable age of the last event: minutes, then hours and minutes, then days. */
export function describeAge(minutes: number | null, i18n?: I18nPort): string {
  if (minutes === null) {
    return '—';
  }
  if (i18n) {
    if (minutes < 60) {
      return i18n.t('admin.backoffice.ingestion.ageMinutes', { minutes });
    }
    if (minutes < 24 * 60) {
      const hours = Math.floor(minutes / 60);
      const rest = minutes % 60;
      return rest === 0
        ? i18n.t('admin.backoffice.ingestion.ageHours', { hours })
        : i18n.t('admin.backoffice.ingestion.ageHoursMinutes', { hours, minutes: rest });
    }
    return i18n.t('admin.backoffice.ingestion.ageDays', { days: Math.floor(minutes / (24 * 60)) });
  }
  if (minutes < 60) {
    return `hace ${minutes} min`;
  }
  if (minutes < 24 * 60) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest === 0 ? `hace ${hours} h` : `hace ${hours} h ${rest} min`;
  }
  return `hace ${Math.floor(minutes / (24 * 60))} d`;
}

/** Columns of the sources summary table in list view. */
export const SUMMARY_TABLE_COLUMNS: GenericTableColumn[] = [
  { key: 'name', header: 'Tema', sortable: true },
  { key: 'health', header: 'Estado' },
  { key: 'age', header: 'Último evento', sortable: true },
  { key: 'eventsLastHour', header: 'Última hora', sortable: true },
  { key: 'processed', header: 'Procesados', sortable: true },
  { key: 'duplicates', header: 'Duplicados', sortable: true },
  { key: 'deadLettered', header: 'Errores', sortable: true },
  { key: 'errorRatio', header: 'Tasa de error', sortable: true },
];

/** Row actions for the sources summary table. */
export const SUMMARY_TABLE_ACTIONS: GenericTableAction[] = [
  { id: 'view-events', label: 'Ver eventos' },
];

/**
 * Overview of the ingestion monitor (S7, HU08/HU10/HU21, Taiga #11107, #11108): dual view (cards and table)
 * of event producer sources, with their health light, age of last event, events per hour,
 * processed/duplicate/failed counters, explicit error ratio column, and event status in action buttons.
 */
@Component({
  selector: 'app-ingestion-summary-panel',
  standalone: true,
  imports: [
    DatePipe,
    GenericButtonStyle,
    GenericEmptyState,
    GenericTable,
    GenericTableCell,
    GenericViewToggle,
    SourceHealthBadgeComponent,
    TPipe,
  ],
  template: `
    @if (cards().length === 0) {
      <generic-empty-state
        [title]="'admin.backoffice.ingestion.noSourcesTitle' | t"
        [description]="'admin.backoffice.ingestion.noSourcesDescription' | t"
      />
    } @else {
      <div class="panel-header">
        <p
          class="sources-summary"
          [class.needs-attention]="attentionCount() > 0"
          aria-live="polite"
        >
          {{ summaryLabel() }}
        </p>
        <generic-view-toggle
          [mode]="viewMode()"
          (modeChange)="viewMode.set($event)"
          [cardsTitle]="'admin.backoffice.ingestion.viewCards' | t"
          [listTitle]="'admin.backoffice.ingestion.viewList' | t"
        />
      </div>

      @if (viewMode() === 'cards') {
        <!-- The card opens through its button, stretched over the whole card; the health light
             stays above it as its own control, since a tooltip trigger cannot sit inside a button. -->
        <ul class="source-grid">
          @for (card of cards(); track card.stats.sourceTeam) {
            <li
              class="source-card"
              [class.is-late]="card.health === 'STALE'"
              [class.is-degraded]="card.health === 'DEGRADED'"
            >
              <span class="source-top">
                <button
                  genericButton
                  variant="secondary"
                  type="button"
                  class="source-open"
                  [attr.aria-label]="
                    'admin.backoffice.ingestion.viewEventsOfWithStatus'
                      | t: { name: card.name, status: card.statusLabel }
                  "
                  (click)="sourceSelect.emit(card.stats.sourceTeam)"
                >
                  <span class="source-name">{{ card.name }}</span>
                </button>
                <app-source-health-badge class="source-health" [stats]="card.stats" />
              </span>
              <time
                class="last-event"
                [attr.datetime]="card.stats.lastEventAt"
                [attr.title]="
                  card.stats.lastEventAt
                    ? ('admin.backoffice.ingestion.colLastEvent' | t) +
                      ': ' +
                      (card.stats.lastEventAt | date: 'dd/MM/yyyy HH:mm:ss')
                    : null
                "
              >
                {{ 'admin.backoffice.ingestion.colLastEvent' | t }} {{ card.age }}
              </time>
              @if (card.eventsLastHour !== null || card.errorRatio !== null) {
                <span class="counters">
                  @if (card.eventsLastHour !== null) {
                    <span>
                      <b>{{ card.eventsLastHour }}</b>
                      {{ 'admin.backoffice.ingestion.inLastHour' | t }}
                    </span>
                  }
                  @if (card.errorRatio !== null) {
                    <span [class.has-dead-letters]="card.health === 'DEGRADED'">
                      <b>{{ card.errorRatio }}</b>
                      {{ 'admin.backoffice.ingestion.errorsHistorical' | t }}
                    </span>
                  }
                </span>
              }
              <span class="counters">
                <span>
                  <b>{{ card.stats.eventsProcessed }}</b>
                  {{ 'admin.backoffice.ingestion.colProcessed' | t }}
                </span>
                <span>
                  <b>{{ card.stats.duplicatesDiscarded }}</b>
                  {{ 'admin.backoffice.ingestion.colDuplicates' | t }}
                </span>
                <span
                  class="dead-letters"
                  [class.has-dead-letters]="card.stats.deadLettered > 0"
                  [attr.title]="'admin.backoffice.ingestion.unprocessedEvents' | t"
                >
                  <b>{{ card.stats.deadLettered }}</b>
                  {{ 'admin.backoffice.ingestion.withError' | t }}
                </span>
              </span>
              <span class="open-hint" aria-hidden="true">
                {{ 'admin.backoffice.ingestion.viewEvents' | t }} ({{ card.statusLabel }}) →
              </span>
            </li>
          }
        </ul>
      } @else {
        <generic-table
          [columns]="tableColumns"
          [rows]="tableRows()"
          [actions]="tableActions"
          [pageSize]="10"
          [searchable]="false"
          [caption]="'admin.backoffice.ingestion.summaryCaption' | t"
          (actionClick)="onTableAction($event)"
        >
          <ng-template genericTableCell="health" let-row>
            @if (rowHealth(row); as stats) {
              <app-source-health-badge [stats]="stats" />
            }
          </ng-template>
          <ng-template genericTableCell="name" let-row>
            <button
              genericButton
              variant="secondary"
              size="sm"
              type="button"
              class="table-source-button"
              [attr.aria-label]="'admin.backoffice.ingestion.viewEventsOf' | t: { name: row.name }"
              (click)="onSourceClick(row)"
            >
              {{ row.name }}
            </button>
          </ng-template>
          <ng-template genericTableCell="age" let-row>
            <span>{{ row.ageDisplay }}</span>
          </ng-template>
          <ng-template genericTableCell="errorRatio" let-row>
            <span [class.table-error-highlight]="row.isDegraded">
              {{ row.errorRatioDisplay }}
            </span>
          </ng-template>
        </generic-table>
      }

      <p class="threshold-note">
        {{ 'admin.backoffice.ingestion.thresholdNote' | t: { minutes: thresholdMinutes() } }}
      </p>
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: 0.75rem;
      }

      .panel-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
      }

      .table-source-button {
        cursor: pointer;
        font-weight: 600;
        text-decoration: underline;
      }

      .table-source-button:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 2px;
      }

      .table-error-highlight {
        color: var(--tpi-danger);
        font-weight: 600;
      }

      .sources-summary {
        margin: 0;
        font-size: var(--fs-sm, 0.875rem);
        color: var(--tpi-success);
      }

      .sources-summary.needs-attention {
        color: var(--tpi-warning);
      }

      /* Cards share one size whatever the number of sources: they wrap into new rows. */
      .source-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(18rem, 100%), 1fr));
        gap: 1rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .source-card {
        position: relative;
        display: grid;
        align-content: start;
        gap: 0.5rem;
        height: 100%;
        padding: 1rem 1.25rem;
        border: 1px solid var(--tpi-border);
        border-radius: var(--radius-card, 0.5rem);
        background: var(--tpi-surface);
        color: var(--tpi-text);
        cursor: pointer;
        transition:
          border-color 0.15s ease,
          background-color 0.15s ease;
      }

      .source-card.is-late {
        border-left: 3px solid var(--tpi-warning);
      }

      .source-card.is-degraded {
        border-left: 3px solid var(--tpi-danger);
      }

      .source-card:hover {
        border-color: var(--tpi-primary);
        background: color-mix(in srgb, var(--tpi-primary) 6%, var(--tpi-surface));
      }

      .source-top {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem;
      }

      .source-open {
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
      }

      /* The whole card is the click target of its button. */
      .source-open::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: var(--radius-card, 0.5rem);
      }

      .source-open:focus-visible {
        outline: none;
      }

      .source-open:focus-visible::after {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 2px;
      }

      /* Above the stretched button, so its tooltip opens instead of the source. */
      .source-health {
        position: relative;
        z-index: 1;
      }

      .source-name {
        font-size: var(--fs-lg, 1.125rem);
        font-weight: 700;
      }

      /* Above the stretched button too, so their exact-value titles show on hover. */
      .last-event,
      .dead-letters {
        position: relative;
        z-index: 1;
      }

      .last-event {
        justify-self: start;
        font-size: var(--fs-sm, 0.875rem);
        color: var(--tpi-text-secondary);
      }

      .counters {
        display: flex;
        flex-wrap: wrap;
        gap: 0.125rem 1rem;
        font-size: var(--fs-sm, 0.875rem);
        color: var(--tpi-text-secondary);
        font-variant-numeric: tabular-nums;
      }

      .counters b {
        color: var(--tpi-text);
        font-weight: 600;
      }

      .counters .has-dead-letters,
      .counters .has-dead-letters b {
        color: var(--tpi-danger);
      }

      .open-hint {
        justify-self: end;
        font-size: var(--fs-sm, 0.875rem);
        color: var(--tpi-primary);
      }

      .threshold-note {
        margin: 0;
        font-size: var(--fs-xs, 0.8125rem);
        color: var(--tpi-text-secondary);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionSummaryPanelComponent {
  private readonly i18n = inject(I18nPort);
  readonly stats = input.required<SourceIngestionStats[]>();
  /** Emits the source team whose events the admin wants to see. */
  readonly sourceSelect = output<string>();

  /** Current layout mode: cards grid or structured table. */
  readonly viewMode = signal<ViewMode>('cards');

  get tableColumns(): GenericTableColumn[] {
    return [
      { key: 'name', header: this.i18n.t('admin.backoffice.ingestion.colTopic'), sortable: true },
      { key: 'health', header: this.i18n.t('admin.backoffice.ingestion.colStatus') },
      {
        key: 'age',
        header: this.i18n.t('admin.backoffice.ingestion.colLastEvent'),
        sortable: true,
      },
      {
        key: 'eventsLastHour',
        header: this.i18n.t('admin.backoffice.ingestion.colLastHour'),
        sortable: true,
      },
      {
        key: 'processed',
        header: this.i18n.t('admin.backoffice.ingestion.colProcessed'),
        sortable: true,
      },
      {
        key: 'duplicates',
        header: this.i18n.t('admin.backoffice.ingestion.colDuplicates'),
        sortable: true,
      },
      {
        key: 'deadLettered',
        header: this.i18n.t('admin.backoffice.ingestion.colErrors'),
        sortable: true,
      },
      {
        key: 'errorRatio',
        header: this.i18n.t('admin.backoffice.ingestion.colErrorRatio'),
        sortable: true,
      },
    ];
  }
  get tableActions(): GenericTableAction[] {
    return [{ id: 'view-events', label: this.i18n.t('admin.backoffice.ingestion.viewEvents') }];
  }

  /** Rows for the summary table view, enriched with formatted numbers and health stats. */
  readonly tableRows = computed<GenericTableRow[]>(() =>
    this.cards().map(card => ({
      team: card.stats.sourceTeam,
      name: card.name,
      health: card.health,
      statusLabel: card.statusLabel,
      age: card.stats.minutesSinceLastEvent ?? -1,
      ageDisplay: card.age,
      eventsLastHour: card.eventsLastHour ?? '—',
      processed: card.stats.eventsProcessed,
      duplicates: card.stats.duplicatesDiscarded,
      deadLettered: card.stats.deadLettered,
      errorRatio: typeof card.stats.errorRatio === 'number' ? card.stats.errorRatio : -1,
      errorRatioDisplay: card.errorRatio ?? '—',
      isDegraded: card.health === 'DEGRADED',
    })),
  );

  /** Extracts the typed SourceIngestionStats from a table row for the health badge. */
  rowHealth(row: GenericTableRow): SourceIngestionStats | null {
    const team = typeof row['team'] === 'string' ? row['team'] : '';
    return this.stats().find(s => s.sourceTeam === team) ?? null;
  }

  /** Emits the selected source team when clicking the topic name button. */
  onSourceClick(row: GenericTableRow): void {
    if (typeof row['team'] === 'string') {
      this.sourceSelect.emit(row['team']);
    }
  }

  /** Emits the selected source team when an action button is clicked in the table. */
  onTableAction(event: { row: GenericTableRow; action: GenericTableAction }): void {
    if (typeof event.row['team'] === 'string') {
      this.sourceSelect.emit(event.row['team']);
    }
  }

  /** Sources that need attention first (late or never published, then with errors), then by name. */
  readonly cards = computed<SourceSummaryCard[]>(() => {
    this.i18n.lang();
    return this.stats()
      .map(stats => {
        const health = sourceHealth(stats);
        return {
          stats,
          name: sourceLabel(stats.sourceTeam),
          health,
          statusLabel: sourceStatusLabel(health, this.i18n),
          age: describeAge(stats.minutesSinceLastEvent, this.i18n),
          eventsLastHour:
            published(stats) && typeof stats.eventsLastHour === 'number'
              ? stats.eventsLastHour
              : null,
          errorRatio:
            published(stats) && typeof stats.errorRatio === 'number'
              ? formatErrorRatio(stats.errorRatio)
              : null,
        };
      })
      .sort(
        (a, b) => attentionRank(a.health) - attentionRank(b.health) || a.name.localeCompare(b.name),
      );
  });

  /** Late sources, including the ones that never published. */
  readonly lateCount = computed(() => this.cards().filter(card => card.health === 'STALE').length);
  /** On time but with more than 5 % of their events failed. */
  readonly degradedCount = computed(
    () => this.cards().filter(card => card.health === 'DEGRADED').length,
  );
  readonly attentionCount = computed(() => this.lateCount() + this.degradedCount());

  /**
   * One line for every source: "Todos al día", "1 de 6 atrasado", "1 de 6 con errores" or
   * "2 de 6 atrasados y 1 con errores". A source counts once, by its state.
   */
  readonly summaryLabel = computed(() => {
    this.i18n.lang();
    const late = this.lateCount();
    const degraded = this.degradedCount();
    const total = this.stats().length;
    const lateWord =
      late === 1
        ? this.i18n.t('admin.backoffice.ingestion.delayedSingular')
        : this.i18n.t('admin.backoffice.ingestion.delayedPlural');
    if (late === 0 && degraded === 0) {
      return this.i18n.t('admin.backoffice.ingestion.summaryAllGood');
    }
    if (degraded === 0) {
      return this.i18n.t('admin.backoffice.ingestion.summaryLate', {
        late,
        total,
        lateWord,
      });
    }
    if (late === 0) {
      return this.i18n.t('admin.backoffice.ingestion.summaryDegraded', {
        degraded,
        total,
      });
    }
    return this.i18n.t('admin.backoffice.ingestion.summaryBoth', {
      late,
      total,
      lateWord,
      degraded,
    });
  });

  /** PAR-23 is global: the backend sends the same threshold in every source. */
  readonly thresholdMinutes = computed(
    () => this.stats()[0]?.thresholdMinutes ?? DEFAULT_THRESHOLD_MINUTES,
  );
}
