import { DOCUMENT } from '@angular/common';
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
  GenericBackLink,
  GenericButton,
  GenericCallout,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { IngestedEvent, SourceIngestionStats } from '../../data-access/ingestion-event.model';
import { IngestionMonitorService } from '../../data-access/ingestion-monitor.service';
import { IngestionEventsTableComponent } from '../../ui/ingestion-events-table/ingestion-events-table.component';
import { sourceLabel } from '../../data-access/ingestion-labels';
import {
  describeAge,
  IngestionSummaryPanelComponent,
} from '../../ui/ingestion-summary-panel/ingestion-summary-panel.component';
import { SourceHealthBadgeComponent } from '../../ui/source-health-badge/source-health-badge.component';

/** How often the freshness and the open source's events are reloaded while the page stays open. */
export const FRESHNESS_REFRESH_MS = 5_000;

/**
 * Ingestion monitor (S7, HU08/HU10/HU21, Taiga #11106): real-time dashboard of event ingestion
 * and freshness per producer team. It provides a source overview and a drill-down into source events.
 * The page polls for freshness and open events every 5 seconds without showing intrusive update text,
 * uses canonical UI KIT navigation with GenericBackLink, and presents a structured page header with
 * descriptive contextual text.
 */
@Component({
  selector: 'app-ingestion-monitor-page',
  standalone: true,
  imports: [
    GenericBackLink,
    GenericButton,
    GenericCallout,
    GenericSkeleton,
    GenericTitle,
    IngestionSummaryPanelComponent,
    IngestionEventsTableComponent,
    SourceHealthBadgeComponent,
  ],
  template: `
    <section class="ingestion-monitor-page">
      <header class="page-head">
        <div>
          <generic-title [level]="2">Monitor de datos</generic-title>
          <p class="page-description">
            Monitoreo en tiempo real de la frescura e ingesta de eventos de los diferentes temas y
            servicios.
          </p>
        </div>
      </header>

      @if (refreshFailed()) {
        <generic-callout tone="warning" [title]="'Sin actualizar'">
          <p>No se pudo actualizar la frescura; se muestran los últimos datos recibidos.</p>
          <generic-button variant="ghost" size="sm" (click)="freshnessResource.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      }

      @if (selectedSourceTeam(); as team) {
        <!-- Detail view: the events of one source, with its state repeated as context. -->
        <div class="view-head">
          <generic-back-link
            class="back-to-sources"
            href="#"
            label="Temas"
            (click)="$event.preventDefault(); closeSource()"
          />
          <h3>{{ sourceName(team) }}</h3>
          @if (selectedStats(); as stats) {
            <app-source-health-badge [stats]="stats" />
            <span class="view-age">{{ ageOf(stats) }}</span>
          }
        </div>

        @if (eventsRefreshFailed()) {
          <generic-callout tone="warning" [title]="'Sin actualizar'">
            <p>No se pudieron actualizar los eventos; se muestran los últimos recibidos.</p>
            <generic-button variant="ghost" size="sm" (click)="eventsResource.reload()">
              Reintentar
            </generic-button>
          </generic-callout>
        }

        <!-- A background reload keeps the table: spinner and error only without events to show. -->
        @if (!hasEvents() && eventsResource.isLoading()) {
          <div role="status" aria-busy="true">
            <span class="tpi-sr-only">Cargando eventos de ingesta...</span>
            <generic-skeleton variant="text" [lines]="6" aria-hidden="true" />
          </div>
        } @else if (!hasEvents() && eventsResource.error()) {
          <generic-callout tone="danger" [title]="'Error'">
            <p>No se pudieron cargar los eventos de ingesta.</p>
            <generic-button variant="ghost" size="sm" (click)="eventsResource.reload()">
              Reintentar
            </generic-button>
          </generic-callout>
        } @else {
          <app-ingestion-events-table [events]="events()" [sourceTeam]="team" />
        }
      } @else {
        <!-- Overview: only the state of each source; the events are one click away. -->
        <div class="view-head">
          <div>
            <h3>Temas</h3>
            <p class="view-description">
              Fuentes y servicios productores de eventos monitoreados por el administrador.
            </p>
          </div>
        </div>

        @if (hasFreshness()) {
          <app-ingestion-summary-panel
            [stats]="sourceStats()"
            (sourceSelect)="openSource($event)"
          />
        } @else if (freshnessResource.isLoading()) {
          <div role="status" aria-busy="true">
            <span class="tpi-sr-only">Cargando frescura por tema...</span>
            <generic-skeleton variant="card" aria-hidden="true" />
          </div>
        } @else if (freshnessResource.error()) {
          <generic-callout tone="danger" [title]="'Error'">
            <p>No se pudo cargar la frescura por tema.</p>
            <generic-button variant="ghost" size="sm" (click)="freshnessResource.reload()">
              Reintentar
            </generic-button>
          </generic-callout>
        } @else {
          <app-ingestion-summary-panel
            [stats]="sourceStats()"
            (sourceSelect)="openSource($event)"
          />
        }
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      /* minmax(0, 1fr) keeps the events table scrolling inside its own box. */
      .ingestion-monitor-page {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--page-gap, 1.5rem);
      }

      .page-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
      }

      .page-description {
        margin: 0.25rem 0 0;
        font-size: 0.9375rem;
        color: var(--tpi-text-secondary);
      }

      .view-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem;
        min-height: 2.5rem;
      }

      .view-head h3 {
        margin: 0;
        font-size: 1.125rem;
      }

      .view-description {
        margin: 0.125rem 0 0;
        font-size: 0.875rem;
        color: var(--tpi-text-secondary);
      }

      .view-age {
        font-size: 0.875rem;
        color: var(--tpi-text-secondary);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionMonitorPageComponent {
  private readonly service = inject(IngestionMonitorService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private timer: ReturnType<typeof setInterval> | undefined;
  /** True when a minute was skipped with the tab hidden: coming back reads everything at once. */
  private missedWhileHidden = false;

  /** Source whose events are open; empty shows the overview of every source. */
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

  /**
   * Last events of the open source that loaded fine. A background reload keeps
   * them, and so does a failed one; another source starts from scratch.
   */
  private readonly lastEvents = linkedSignal<
    { team: string; loaded: IngestedEvent[] | undefined },
    IngestedEvent[] | undefined
  >({
    source: () => ({
      team: this.selectedSourceTeam(),
      loaded: this.eventsResource.hasValue() ? this.eventsResource.value() : undefined,
    }),
    computation: (current, previous) =>
      current.loaded ?? (previous?.source.team === current.team ? previous.value : undefined),
  });

  /** True once the events of the open source loaded at least once. */
  readonly hasEvents = computed(() => this.lastEvents() !== undefined);
  /** True when the latest events reload failed and older events stay on screen. */
  readonly eventsRefreshFailed = computed(
    () => this.hasEvents() && Boolean(this.eventsResource.error()),
  );
  readonly events = computed(() => this.lastEvents() ?? []);
  /** Stats of the open source, for the detail header. */
  readonly selectedStats = computed(() =>
    this.sourceStats().find(stats => stats.sourceTeam === this.selectedSourceTeam()),
  );

  protected readonly sourceName = sourceLabel;
  protected readonly ageOf = (stats: SourceIngestionStats): string =>
    describeAge(stats.minutesSinceLastEvent);

  constructor() {
    this.startPolling();
    const onVisibilityChange = (): void => {
      if (this.missedWhileHidden && this.document.visibilityState === 'visible') {
        this.missedWhileHidden = false;
        this.reloadAll();
      }
    };
    this.document.addEventListener('visibilitychange', onVisibilityChange);
    this.destroyRef.onDestroy(() => {
      this.stopPolling();
      this.document.removeEventListener('visibilitychange', onVisibilityChange);
    });
  }

  openSource(sourceTeam: string): void {
    this.selectedSourceTeam.set(sourceTeam);
    // Opening a source loads its events right away: restart the pace so the
    // next reload is a full period away, not whatever was left of the old one.
    this.startPolling();
  }

  closeSource(): void {
    this.selectedSourceTeam.set('');
  }

  /**
   * The backend computes "minutes since the last event" when it answers, so
   * a page left open would show an old freshness without a periodic reload.
   * The events of the open source follow the same pace; the overview shows none.
   * A tab in the background skips the reload: nobody is looking at it. Coming
   * back to it reads everything at once, so the freshness is not a minute old.
   */
  private startPolling(): void {
    this.stopPolling();
    this.timer = setInterval(() => {
      if (this.document.visibilityState === 'hidden') {
        this.missedWhileHidden = true;
        return;
      }
      this.reloadAll();
    }, FRESHNESS_REFRESH_MS);
  }

  private reloadAll(): void {
    this.freshnessResource.reload();
    if (this.selectedSourceTeam() !== '') {
      this.eventsResource.reload();
    }
  }

  private stopPolling(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }
}
