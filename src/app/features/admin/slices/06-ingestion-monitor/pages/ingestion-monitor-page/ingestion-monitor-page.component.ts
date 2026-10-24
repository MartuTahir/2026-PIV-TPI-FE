import { DOCUMENT, formatDate } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  effect,
  linkedSignal,
  LOCALE_ID,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericCallout, GenericSkeleton, GenericTitle } from '@2026-p4-fe/ui';

import { BreadcrumbService } from '../../../../../../core/layout/breadcrumb/breadcrumb.service';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { BackLinkComponent } from '../../../../../../shared/ui/back-link/back-link.component';

import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import {
  eventScope,
  IngestedEvent,
  SourceIngestionStats,
} from '../../data-access/ingestion-event.model';
import { IngestionMonitorService } from '../../data-access/ingestion-monitor.service';
import { IngestionEventsTableComponent } from '../../ui/ingestion-events-table/ingestion-events-table.component';
import { sourceLabel } from '../../data-access/ingestion-labels';
import {
  describeAge,
  IngestionSummaryPanelComponent,
} from '../../ui/ingestion-summary-panel/ingestion-summary-panel.component';
import { SourceHealthBadgeComponent } from '../../ui/source-health-badge/source-health-badge.component';
import { INGESTION_MONITOR_HELP_TOPICS } from '../../help-topics';

/** How often the freshness and the open source's events are reloaded while the page stays open. */
export const FRESHNESS_REFRESH_MS = 5_000;

/** A read that is done and answered fine: not loading, not failed, with a value. */
function readFine(resource: {
  hasValue: () => boolean;
  isLoading: () => boolean;
  error: () => unknown;
}): boolean {
  return resource.hasValue() && !resource.isLoading() && !resource.error();
}

/**
 * Ingestion monitor (S7, HU08/HU10/HU21, Taiga #11106): real-time dashboard of event ingestion
 * and freshness per producer team. It provides a source overview and a drill-down into source events.
 */
@Component({
  selector: 'app-ingestion-monitor-page',
  standalone: true,
  imports: [
    BackLinkComponent,
    GenericButton,
    GenericCallout,
    GenericSkeleton,
    GenericTitle,
    HelpHintComponent,
    TPipe,
    IngestionSummaryPanelComponent,
    IngestionEventsTableComponent,
    SourceHealthBadgeComponent,
  ],
  providers: [CourseLookupService],
  template: `
    <section class="ingestion-monitor-page">
      <header class="page-head">
        <div class="title-row">
          <generic-title [level]="1">
            {{ 'admin.backoffice.ingestion.pageTitle' | t }}
          </generic-title>
          <app-help-hint [topic]="help.dataMonitor" />
        </div>
        <p class="page-description">{{ 'admin.backoffice.ingestion.pageDescription' | t }}</p>
      </header>

      @if (refreshFailed()) {
        <generic-callout tone="warning" [title]="'admin.backoffice.ingestion.notUpdatedTitle' | t">
          <p>{{ 'admin.backoffice.ingestion.freshnessFailed' | t }}</p>
          <generic-button action variant="ghost" size="sm" (click)="freshnessResource.reload()">
            {{ 'admin.backoffice.ingestion.retry' | t }}
          </generic-button>
        </generic-callout>
      }

      @if (team(); as team) {
        <!-- Detail view: the events of one source, with its state repeated as context. -->
        <div class="view-head">
          <app-back-link
            class="back-to-sources"
            [to]="['/admin/ingestion']"
            [label]="'admin.backoffice.ingestion.topics' | t"
          />
          <generic-title [level]="2">{{ sourceName(team) }}</generic-title>
          @if (selectedStats(); as stats) {
            <app-source-health-badge [stats]="stats" />
            <span class="view-age">{{ ageOf(stats) }}</span>
          }
        </div>

        @if (eventsRefreshFailed()) {
          <generic-callout
            tone="warning"
            [title]="'admin.backoffice.ingestion.notUpdatedTitle' | t"
          >
            <p>{{ 'admin.backoffice.ingestion.eventsFailed' | t }}</p>
            <generic-button action variant="ghost" size="sm" (click)="eventsResource.reload()">
              {{ 'admin.backoffice.ingestion.retry' | t }}
            </generic-button>
          </generic-callout>
        }

        <!-- A background reload keeps the table: spinner and error only without events to show. -->
        @if (!hasEvents() && eventsResource.isLoading()) {
          <div role="status" aria-busy="true">
            <span class="tpi-sr-only">{{ 'admin.backoffice.ingestion.loadingEvents' | t }}</span>
            <generic-skeleton variant="text" [lines]="6" aria-hidden="true" />
          </div>
        } @else if (!hasEvents() && eventsResource.error()) {
          <generic-callout
            tone="danger"
            [title]="'admin.backoffice.ingestion.eventsErrorTitle' | t"
          >
            <p>{{ 'admin.backoffice.ingestion.loadEventsError' | t }}</p>
            <generic-button action variant="ghost" size="sm" (click)="eventsResource.reload()">
              {{ 'admin.backoffice.ingestion.retry' | t }}
            </generic-button>
          </generic-callout>
        } @else {
          <app-ingestion-events-table
            [events]="events()"
            [sourceTeam]="team"
            [courseNames]="courses.names()"
          />
        }
      } @else {
        <!-- Overview: only the state of each source; the events are one click away. -->
        <div class="view-head">
          <div class="title-row">
            <generic-title [level]="2">{{ 'admin.backoffice.ingestion.topics' | t }}</generic-title>
            <app-help-hint [topic]="help.sourceStates" />
          </div>
        </div>

        @if (hasFreshness()) {
          <app-ingestion-summary-panel
            [stats]="sourceStats()"
            (sourceSelect)="openSource($event)"
          />
        } @else if (freshnessResource.isLoading()) {
          <div role="status" aria-busy="true">
            <span class="tpi-sr-only">{{ 'admin.backoffice.ingestion.loadingFreshness' | t }}</span>
            <generic-skeleton variant="card" aria-hidden="true" />
          </div>
        } @else if (freshnessResource.error()) {
          <generic-callout
            tone="danger"
            [title]="'admin.backoffice.ingestion.freshnessErrorTitle' | t"
          >
            <p>{{ 'admin.backoffice.ingestion.freshnessLoadError' | t }}</p>
            <generic-button action variant="ghost" size="sm" (click)="freshnessResource.reload()">
              {{ 'admin.backoffice.ingestion.retry' | t }}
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
  styleUrl: './ingestion-monitor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionMonitorPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly locale = inject(LOCALE_ID);
  private readonly service = inject(IngestionMonitorService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  protected readonly courses = inject(CourseLookupService);
  private timer: ReturnType<typeof setInterval> | undefined;
  /** True when a minute was skipped with the tab hidden: coming back reads everything at once. */
  private missedWhileHidden = false;

  /** Source from the `ingestion/:team` route; empty on `ingestion`, which shows every source. */
  readonly team = input('', { transform: (value: string | undefined) => value ?? '' });

  readonly freshnessResource = this.service.freshnessResource();
  readonly eventsResource = this.service.eventsResource(() => this.team());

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
      team: this.team(),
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
    this.sourceStats().find(stats => stats.sourceTeam === this.team()),
  );

  /**
   * When everything on screen last read fine: the freshness and, with a source open, its events.
   * A failed read leaves it where it was, next to the "Sin actualizar" note.
   */
  readonly updatedAt = signal<Date | null>(null);

  /** "Actualizado 14:05 · se actualiza cada minuto", once something loaded. */
  readonly updatedAtText = computed(() => {
    this.i18n.lang();
    const at = this.updatedAt();
    return at
      ? this.i18n.t('admin.backoffice.ingestion.updatedAtMinute', {
          time: formatDate(at, 'HH:mm', this.locale),
        })
      : '';
  });

  private readonly markUpdated = effect(() => {
    const eventsRead = this.team() === '' || readFine(this.eventsResource);
    if (readFine(this.freshnessResource) && eventsRead) {
      this.updatedAt.set(new Date());
    }
  });

  protected readonly help = INGESTION_MONITOR_HELP_TOPICS;
  protected readonly sourceName = sourceLabel;
  protected readonly ageOf = (stats: SourceIngestionStats): string =>
    describeAge(stats.minutesSinceLastEvent, this.i18n);

  constructor() {
    // The route names no source's label: the page adds it after the "Ingestión" crumb, which then
    // links back to the overview.
    inject(BreadcrumbService).bindPageCrumbs(() => {
      const team = this.team();
      return team ? [{ label: sourceLabel(team) }] : [];
    });
    // A course is shown by its name: ask for the course of each event that has one. Without any,
    // nothing is asked, so a backend that does not send the scope yet costs no extra request.
    effect(() => {
      const ids = new Set<string>();
      for (const event of this.events()) {
        const courseId = (event.courseId ?? '').trim();
        if (eventScope(event) === 'COURSE' && courseId !== '') {
          ids.add(courseId);
        }
      }
      if (ids.size > 0) {
        untracked(() => this.courses.request(ids));
      }
    });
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

  /**
   * Goes to the events of a source. The route builds a new page, so the polling starts over and
   * the next reload is a full period away.
   */
  openSource(sourceTeam: string): void {
    void this.router.navigate(['/admin/ingestion', sourceTeam]);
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
    if (this.team() !== '') {
      this.eventsResource.reload();
    }
  }

  private stopPolling(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }
}
