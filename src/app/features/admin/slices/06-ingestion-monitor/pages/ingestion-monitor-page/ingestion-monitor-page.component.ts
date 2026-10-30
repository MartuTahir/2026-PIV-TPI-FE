import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
  GenericTabItem,
  GenericTabs,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { BreadcrumbService } from '../../../../../../core/layout/breadcrumb/breadcrumb.service';
import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';

import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { MONITOR_KEY } from '../../data-access/ingestion-guidance';
import { sourceLabel } from '../../data-access/ingestion-labels';
import {
  DEFAULT_INGESTION_PERIOD,
  INGESTION_PERIODS,
  IngestionOverview,
  IngestionPeriodKey,
} from '../../data-access/ingestion-monitor.model';
import { IngestionMonitorService } from '../../data-access/ingestion-monitor.service';
import { pageOfQuery } from '../../data-access/ingestion-paging';
import { INGESTION_MONITOR_HELP_TOPICS } from '../../help-topics';
import { IngestionFailuresPanelComponent } from '../../ui/ingestion-failures-panel/ingestion-failures-panel.component';
import { IngestionHistoryPanelComponent } from '../../ui/ingestion-history-panel/ingestion-history-panel.component';
import {
  IngestionSourcesTableComponent,
  SourceAction,
} from '../../ui/ingestion-sources-table/ingestion-sources-table.component';
import { IngestionSummaryComponent } from '../../ui/ingestion-summary/ingestion-summary.component';

/** How often the overview and the first page of the open list are read again while visible. */
export const MONITOR_REFRESH_MS = 10_000;

/** Tabs below the sources table. */
export type MonitorTab = 'failures' | 'history';

/**
 * Ingestion monitor (S7, HU08/HU10/HU21; period, failures and history since backend V57): the
 * state of every source the Backoffice knows, the failures of the period with their reason, and
 * the accepted events. Everything on screen comes from the backend over one explicit period that
 * ends now; nothing is estimated here.
 */
@Component({
  selector: 'app-ingestion-monitor-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericSegmented,
    GenericSkeleton,
    GenericTabs,
    GenericTitle,
    HelpHintComponent,
    IngestionFailuresPanelComponent,
    IngestionHistoryPanelComponent,
    IngestionSourcesTableComponent,
    IngestionSummaryComponent,
    TPipe,
  ],
  providers: [CourseLookupService],
  templateUrl: './ingestion-monitor-page.component.html',
  styleUrl: './ingestion-monitor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionMonitorPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  private readonly service = inject(IngestionMonitorService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  /** Panel of the open tab: a source action takes the reader down to it. */
  private readonly tabPanel = viewChild<ElementRef<HTMLElement>>('tabPanel');
  private timer: ReturnType<typeof setInterval> | undefined;
  /** True when a refresh was skipped with the tab hidden: coming back reads everything at once. */
  private missedWhileHidden = false;

  /** Source from the `ingestion/:team` route: the lists open filtered by it. */
  readonly team = input('', { transform: (value: string | undefined) => value ?? '' });

  readonly period = signal<IngestionPeriodKey>(DEFAULT_INGESTION_PERIOD);
  /** Instant the period ends at; each refresh moves it to now. */
  private readonly now = signal(Date.now());
  /** End of the period (exclusive), to the second, as the backend reads it. */
  readonly to = computed(() => new Date(Math.floor(this.now() / 1000) * 1000).toISOString());
  /** Start of the period, to the second. */
  readonly from = computed(() =>
    new Date(Date.parse(this.to()) - INGESTION_PERIODS[this.period()]).toISOString(),
  );

  /** Source the lists are filtered by: the route's at first, then the one the admin picks. */
  readonly sourceTeam = linkedSignal(() => this.team());
  readonly activeTab = linkedSignal<MonitorTab>(() =>
    this.team() === '' ? 'failures' : 'history',
  );

  readonly overviewResource = this.service.overviewResource(() => this.from());

  // Resource.value() throws while the resource is in error, and a failed reload is routine with
  // the polling: read it only through hasValue(). A reload of the same period, even a failed one,
  // keeps the last data; another period never shows the figures of the previous one.
  private readonly lastOverview = pageOfQuery<IngestionOverview>(
    () => this.period(),
    () => (this.overviewResource.hasValue() ? this.overviewResource.value() : undefined),
  );

  readonly overview = computed(() => this.lastOverview());
  readonly refreshFailed = computed(
    () => this.overview() !== undefined && Boolean(this.overviewResource.error()),
  );
  /** When the backend computed the figures on screen, in local time. */
  readonly updatedAt = computed(() => {
    const overview = this.overview();
    return overview === undefined ? '' : this.format.time(overview.generatedAt);
  });

  readonly periodOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return (Object.keys(INGESTION_PERIODS) as IngestionPeriodKey[]).map(key => ({
      value: key,
      label: this.i18n.t(`${MONITOR_KEY}.period.${key}`),
    }));
  });

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'failures', label: this.i18n.t(`${MONITOR_KEY}.tabs.failures`) },
      { id: 'history', label: this.i18n.t(`${MONITOR_KEY}.tabs.history`) },
    ];
  });

  protected readonly help = INGESTION_MONITOR_HELP_TOPICS;

  constructor() {
    // The route names no source's label: the page adds it after the "Ingestión" crumb.
    inject(BreadcrumbService).bindPageCrumbs(() => {
      const team = this.team();
      return team ? [{ label: sourceLabel(team, this.i18n) }] : [];
    });
    this.startPolling();
    const onVisibilityChange = (): void => {
      if (this.missedWhileHidden && this.document.visibilityState === 'visible') {
        this.missedWhileHidden = false;
        this.refresh();
      }
    };
    this.document.addEventListener('visibilitychange', onVisibilityChange);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(this.timer);
      this.document.removeEventListener('visibilitychange', onVisibilityChange);
    });
  }

  /**
   * Moves the end of the period to now: the overview and the first page of the open list are read
   * again. A later page keeps the period it was opened with, so its rows do not shift.
   */
  refresh(): void {
    const before = this.from();
    this.now.set(Date.now());
    // Twice within the same second the period does not move: ask again anyway.
    if (this.from() === before) {
      this.overviewResource.reload();
    }
  }

  protected setPeriod(value: string): void {
    if (value in INGESTION_PERIODS) {
      this.period.set(value as IngestionPeriodKey);
      this.refresh();
    }
  }

  protected setTab(value: string): void {
    this.activeTab.set(value === 'history' ? 'history' : 'failures');
  }

  /** A source row asks for its failures or its events: the list opens filtered by it. */
  // After the next render the panel already shows the chosen list: scrolling sooner would land
  // on the old one. The focus moves with it, so a keyboard user lands on the list as well.
  protected onSourceAction(event: { sourceTeam: string; action: SourceAction }): void {
    this.sourceTeam.set(event.sourceTeam);
    this.activeTab.set(event.action);
    afterNextRender(
      () => {
        const panel = this.tabPanel()?.nativeElement;
        panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        panel?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  // A tab in the background skips the refresh: nobody is looking at it.
  private startPolling(): void {
    this.timer = setInterval(() => {
      if (this.document.visibilityState === 'hidden') {
        this.missedWhileHidden = true;
        return;
      }
      this.refresh();
    }, MONITOR_REFRESH_MS);
  }
}
