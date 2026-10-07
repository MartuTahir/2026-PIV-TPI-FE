import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import {
  INGESTION_EVENTS_LIMIT,
  SourceIngestionStats,
} from '../../data-access/ingestion-event.model';
import { IngestionMonitorService } from '../../data-access/ingestion-monitor.service';
import { FreshnessHeaderBadgeComponent } from '../../ui/freshness-header-badge/freshness-header-badge.component';
import { IngestionEventsTableComponent } from '../../ui/ingestion-events-table/ingestion-events-table.component';
import { IngestionSummaryPanelComponent } from '../../ui/ingestion-summary-panel/ingestion-summary-panel.component';

const ALL_SOURCES_OPTION: GenericSegmentedOption = { value: '', label: 'Todos' };

/** How often the freshness is reloaded while the page stays open. */
export const FRESHNESS_REFRESH_MS = 60_000;

/**
 * Ingestion monitor (S7, HU08/HU10): an overall freshness badge in the
 * header, per-source counters with their own freshness and the latest
 * ingested events, filterable by source team. Each block loads and fails
 * independently.
 */
@Component({
  selector: 'app-ingestion-monitor-page',
  standalone: true,
  imports: [
    GenericSpinner,
    GenericCallout,
    GenericButton,
    GenericSegmented,
    GenericTitle,
    FreshnessHeaderBadgeComponent,
    IngestionSummaryPanelComponent,
    IngestionEventsTableComponent,
  ],
  template: `
    <section class="ingestion-monitor-page">
      <header>
        <div class="title-row">
          <generic-title [level]="2">Monitor de datos</generic-title>
          @if (hasFreshness()) {
            <app-freshness-header-badge [stats]="sourceStats()" [refreshFailed]="refreshFailed()" />
          }
          <generic-button class="refresh" variant="ghost" size="sm" (click)="refresh()">
            Actualizar
          </generic-button>
        </div>
        <p class="context">
          Eventos que consume el backoffice: se descartan los repetidos por eventId, los que fallan
          van al Dead Letter Topic y cada tema tiene una frescura esperada (PAR-23).
        </p>
      </header>

      <h3 class="visually-hidden">Resumen por tema</h3>
      @if (hasFreshness()) {
        @if (refreshFailed()) {
          <generic-callout tone="warning" title="Sin actualizar">
            <p>No se pudo actualizar la frescura; se muestran los últimos datos recibidos.</p>
            <generic-button variant="ghost" size="sm" (click)="freshnessResource.reload()">
              Reintentar
            </generic-button>
          </generic-callout>
        }
        <app-ingestion-summary-panel [stats]="sourceStats()" />
      } @else if (freshnessResource.isLoading()) {
        <generic-spinner label="Cargando frescura por tema..." />
      } @else if (freshnessResource.error()) {
        <generic-callout tone="danger" title="Error">
          <p>No se pudo cargar la frescura por tema.</p>
          <generic-button variant="ghost" size="sm" (click)="freshnessResource.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else {
        <app-ingestion-summary-panel [stats]="sourceStats()" />
      }

      <div class="events-header">
        <h3>Últimos {{ eventsLimit }} eventos</h3>
        <generic-segmented
          label="Filtrar por tema"
          [options]="sourceOptions()"
          [value]="selectedSourceTeam()"
          (valueChange)="selectedSourceTeam.set($event)"
        />
      </div>
      @if (eventsResource.isLoading()) {
        <generic-spinner label="Cargando eventos de ingesta..." />
      } @else if (eventsResource.error()) {
        <generic-callout tone="danger" title="Error">
          <p>No se pudieron cargar los eventos de ingesta.</p>
          <generic-button variant="ghost" size="sm" (click)="eventsResource.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else {
        <app-ingestion-events-table [events]="events()" />
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      /* minmax(0, 1fr) keeps wide content (the events table) scrolling inside
         its own box instead of widening the page on narrow screens. */
      .ingestion-monitor-page {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 1.5rem;
        padding: 1.5rem;
      }

      .title-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem;
      }

      .title-row h2 {
        margin: 0;
      }

      .refresh {
        margin-left: auto;
      }

      .context {
        margin: 0;
        color: var(--tpi-text-secondary);
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
      }

      .events-header {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        justify-content: space-between;
        gap: 1rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionMonitorPageComponent {
  private readonly service = inject(IngestionMonitorService);
  private readonly destroyRef = inject(DestroyRef);

  readonly eventsLimit = INGESTION_EVENTS_LIMIT;
  /** Source team used to filter the events table; empty means every source. */
  readonly selectedSourceTeam = signal('');

  readonly freshnessResource = this.service.freshnessResource();
  readonly eventsResource = this.service.eventsResource(() => this.selectedSourceTeam());

  // Resource.value() throws while the resource is in error, and the polling
  // makes a failed reload routine: read it only through hasValue().
  /**
   * Last freshness that loaded fine. A background reload keeps it, and so
   * does a failed one: the badge and the cards stay with the latest data.
   */
  private readonly lastFreshness = linkedSignal<
    SourceIngestionStats[] | undefined,
    SourceIngestionStats[] | undefined
  >({
    source: () => (this.freshnessResource.hasValue() ? this.freshnessResource.value() : undefined),
    computation: (current, previous) => current ?? previous?.value,
  });

  /** True once the freshness loaded at least once. */
  readonly hasFreshness = computed(() => this.lastFreshness() !== undefined);
  /** True when the latest reload failed and older data stays on screen. */
  readonly refreshFailed = computed(
    () => this.hasFreshness() && Boolean(this.freshnessResource.error()),
  );
  readonly sourceStats = computed(() => this.lastFreshness() ?? []);
  readonly events = computed(() =>
    this.eventsResource.hasValue() ? this.eventsResource.value() : [],
  );
  readonly sourceOptions = computed<GenericSegmentedOption[]>(() => [
    ALL_SOURCES_OPTION,
    ...this.sourceStats().map(stats => ({ value: stats.sourceTeam, label: stats.sourceTeam })),
  ]);

  constructor() {
    // The backend computes "minutes since the last event" when it answers, so
    // a page left open would show an old freshness without a periodic reload.
    const timer = setInterval(() => this.freshnessResource.reload(), FRESHNESS_REFRESH_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  /** Reloads the freshness and the latest events on demand. */
  refresh(): void {
    this.freshnessResource.reload();
    this.eventsResource.reload();
  }
}
