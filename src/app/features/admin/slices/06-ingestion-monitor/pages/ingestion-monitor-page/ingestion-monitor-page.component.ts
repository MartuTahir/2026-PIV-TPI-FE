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
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { IngestedEvent, SourceIngestionStats } from '../../data-access/ingestion-event.model';
import { IngestionMonitorService } from '../../data-access/ingestion-monitor.service';
import { IngestionEventsTableComponent } from '../../ui/ingestion-events-table/ingestion-events-table.component';
import { sourceLabel } from '../../data-access/ingestion-labels';
import {
  describeAge,
  describeFreshness,
  IngestionSummaryPanelComponent,
} from '../../ui/ingestion-summary-panel/ingestion-summary-panel.component';

/** How often the freshness and the open source's events are reloaded while the page stays open. */
export const FRESHNESS_REFRESH_MS = 60_000;

/**
 * Ingestion monitor (S7, HU08/HU10) in two views: first one card per source with
 * its freshness and counters; opening a card shows that source's latest events.
 * Each block loads and fails independently.
 */
@Component({
  selector: 'app-ingestion-monitor-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericSpinner,
    GenericTitle,
    IngestionSummaryPanelComponent,
    IngestionEventsTableComponent,
  ],
  template: `
    <section class="ingestion-monitor-page">
      <!-- The tab above already names the screen: the title stays for screen readers only. -->
      <generic-title class="visually-hidden" [level]="2">Monitor de datos</generic-title>

      @if (refreshFailed()) {
        <generic-callout tone="warning" title="Sin actualizar">
          <p>No se pudo actualizar la frescura; se muestran los últimos datos recibidos.</p>
          <generic-button variant="ghost" size="sm" (click)="freshnessResource.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      }

      @if (selectedSourceTeam(); as team) {
        <!-- Detail view: the events of one source, with its state repeated as context. -->
        <div class="view-head">
          <generic-button variant="ghost" size="sm" (click)="closeSource()">← Temas</generic-button>
          <h3>{{ sourceName(team) }}</h3>
          @if (selectedStats(); as stats) {
            <generic-badge [tone]="freshnessOf(stats).tone" size="sm">
              {{ freshnessOf(stats).label }}
            </generic-badge>
            <span class="view-age">{{ ageOf(stats) }}</span>
          }
        </div>

        @if (eventsRefreshFailed()) {
          <generic-callout tone="warning" title="Sin actualizar">
            <p>No se pudieron actualizar los eventos; se muestran los últimos recibidos.</p>
            <generic-button variant="ghost" size="sm" (click)="eventsResource.reload()">
              Reintentar
            </generic-button>
          </generic-callout>
        }

        <!-- A background reload keeps the table: spinner and error only without events to show. -->
        @if (!hasEvents() && eventsResource.isLoading()) {
          <generic-spinner label="Cargando eventos de ingesta..." />
        } @else if (!hasEvents() && eventsResource.error()) {
          <generic-callout tone="danger" title="Error">
            <p>No se pudieron cargar los eventos de ingesta.</p>
            <generic-button variant="ghost" size="sm" (click)="eventsResource.reload()">
              Reintentar
            </generic-button>
          </generic-callout>
        } @else {
          <app-ingestion-events-table [events]="events()" />
        }
      } @else {
        <!-- Overview: only the state of each source; the events are one click away. -->
        <div class="view-head">
          <h3>Temas</h3>
        </div>

        @if (hasFreshness()) {
          <app-ingestion-summary-panel
            [stats]="sourceStats()"
            (sourceSelect)="openSource($event)"
          />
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
        gap: 1rem;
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

      .view-age {
        font-size: 0.875rem;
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
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionMonitorPageComponent {
  private readonly service = inject(IngestionMonitorService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private timer: ReturnType<typeof setInterval> | undefined;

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
  protected readonly freshnessOf = describeFreshness;
  protected readonly ageOf = (stats: SourceIngestionStats): string =>
    describeAge(stats.minutesSinceLastEvent);

  constructor() {
    this.startPolling();
    this.destroyRef.onDestroy(() => this.stopPolling());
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
   * A tab in the background skips the reload: nobody is looking at it.
   */
  private startPolling(): void {
    this.stopPolling();
    this.timer = setInterval(() => {
      if (this.document.visibilityState === 'hidden') {
        return;
      }
      this.freshnessResource.reload();
      if (this.selectedSourceTeam() !== '') {
        this.eventsResource.reload();
      }
    }, FRESHNESS_REFRESH_MS);
  }

  private stopPolling(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }
}
