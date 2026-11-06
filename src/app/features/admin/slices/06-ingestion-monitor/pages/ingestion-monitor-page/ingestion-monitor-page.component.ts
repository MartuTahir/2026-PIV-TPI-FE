import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericDateField,
  GenericNavTabItem,
  GenericNavTabLink,
  GenericNavTabs,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { SystemSettingsService } from '../../../../../../core/config/system-settings';
import { BreadcrumbService } from '../../../../../../core/layout/breadcrumb/breadcrumb.service';
import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';

import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { MONITOR_KEY } from '../../data-access/ingestion-guidance';
import { sourceLabel } from '../../data-access/ingestion-labels';
import {
  ALL_HISTORY_FROM,
  DEFAULT_INGESTION_PERIOD,
  INGESTION_PERIODS,
  IngestionOverview,
  IngestionPeriodKey,
} from '../../data-access/ingestion-monitor.model';
import { IngestionMonitorService } from '../../data-access/ingestion-monitor.service';
import {
  IngestionDateRangeProblem,
  ingestionDateRangeProblem,
  IngestionWindow,
  pageOfQuery,
  resolveCustomWindow,
} from '../../data-access/ingestion-paging';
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

/** Views of the monitor: the sources, their errors and the received events. */
export type MonitorView = 'sources' | 'failures' | 'history';

/** Value of the `view` query parameter of each view; the sources need none. */
const VIEW_PARAM: Readonly<Record<MonitorView, string | null>> = {
  sources: null,
  failures: 'errors',
  history: 'events',
};

/** The view a `view` query parameter names; anything else is the sources. */
export function viewOf(param: string): MonitorView {
  if (param === VIEW_PARAM.failures) {
    return 'failures';
  }
  return param === VIEW_PARAM.history ? 'history' : 'sources';
}

function periodOf(param: string): IngestionPeriodKey {
  return param in INGESTION_PERIODS ? (param as IngestionPeriodKey) : DEFAULT_INGESTION_PERIOD;
}

/**
 * Ingestion monitor (S7, HU08/HU10/HU21; period, failures and history since backend V57): the
 * state of every source the Backoffice knows, the failures of the period with their reason, and
 * the accepted events. Everything on screen comes from the backend over one explicit period that
 * ends now, or over the whole history; nothing is estimated here.
 *
 * The sources, the errors and the received events are three views of the same screen, each with
 * the whole width: the summary stays on top and the view travels in the URL (`?view=errors`,
 * `?view=events`) with the period and the source, so a view can be linked to and the browser's
 * back button returns to the previous one. Staying on the same route keeps the polling and the
 * figures already loaded when the admin switches views.
 */
@Component({
  selector: 'app-ingestion-monitor-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericDateField,
    GenericNavTabLink,
    GenericNavTabs,
    GenericSegmented,
    GenericSkeleton,
    GenericSubtitle,
    GenericTitle,
    HelpHintComponent,
    IngestionFailuresPanelComponent,
    IngestionHistoryPanelComponent,
    IngestionSourcesTableComponent,
    IngestionSummaryComponent,
    RouterLink,
    TPipe,
  ],
  providers: [CourseLookupService],
  templateUrl: './ingestion-monitor-page.component.html',
  styleUrl: './ingestion-monitor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionMonitorPageComponent {
  protected readonly i18n = inject(I18nPort);
  private readonly systemSettings = inject(SystemSettingsService);
  private readonly format = inject(RegionalFormatService);
  private readonly service = inject(IngestionMonitorService);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private timer: ReturnType<typeof setInterval> | undefined;
  /** True when a refresh was skipped with the tab hidden: coming back reads everything at once. */
  private missedWhileHidden = false;

  /** Source from the old `ingestion/:team` route: it opens the received events of that source. */
  readonly team = input('', { transform: (value: string | undefined) => value ?? '' });
  /** `view` query parameter: `errors`, `events`, or none for the sources. */
  readonly view = input('', { transform: (value: string | undefined) => value ?? '' });
  /** `source` query parameter: the lists open filtered by it. */
  readonly source = input('', { transform: (value: string | undefined) => value ?? '' });
  /** `period` query parameter; the whole history when absent or unknown. */
  readonly period = input('', { transform: (value: string | undefined) => value ?? '' });

  /** View on screen; the old team route opens the received events. */
  readonly activeView = computed<MonitorView>(() =>
    this.view() === '' && this.team() !== '' ? 'history' : viewOf(this.view()),
  );

  /** Period on screen: the URL's at first, then the one the admin picks. */
  readonly selectedPeriod = linkedSignal<IngestionPeriodKey>(() => periodOf(this.period()));
  /** Custom date range filters (`YYYY-MM-DD` in SYS-02) at the top of the monitor. */
  readonly dateFrom = signal('');
  readonly dateTo = signal('');

  /** Instant the period ends at; each refresh moves it to now. */
  private readonly now = signal(Date.now());
  private readonly timeZone = computed(() => this.systemSettings.settings().timeZone);

  /** End of the preset period (exclusive), to the second, as the backend reads it. */
  private readonly presetTo = computed(() =>
    new Date(Math.floor(this.now() / 1000) * 1000).toISOString(),
  );
  /** Start of the preset period, to the second; the whole history has a fixed start the requests replace. */
  private readonly presetFrom = computed(() => {
    const length = INGESTION_PERIODS[this.selectedPeriod()];
    return length === null
      ? ALL_HISTORY_FROM
      : new Date(Date.parse(this.presetTo()) - length).toISOString();
  });

  readonly dateRangeProblem = computed<IngestionDateRangeProblem | null>(() =>
    ingestionDateRangeProblem(this.dateFrom(), this.dateTo(), this.presetTo(), this.timeZone()),
  );

  readonly dateToError = computed<string>(() => {
    this.i18n.lang();
    const problem = this.dateRangeProblem();
    return problem ? this.i18n.t(`${MONITOR_KEY}.filters.dateRangeProblem.${problem}`) : '';
  });

  readonly hasCustomDates = computed(
    () => this.dateFrom().trim() !== '' || this.dateTo().trim() !== '',
  );

  /** Effective window resolved from the preset period or custom dates. */
  private readonly resolvedWindow = linkedSignal<IngestionWindow | null, IngestionWindow>({
    source: () =>
      resolveCustomWindow(
        this.dateFrom(),
        this.dateTo(),
        { from: this.presetFrom(), to: this.presetTo() },
        this.timeZone(),
      ),
    computation: (current, previous) =>
      current ?? previous?.value ?? { from: this.presetFrom(), to: this.presetTo() },
  });

  /** End of the active period (exclusive). */
  readonly to = computed(() => this.resolvedWindow().to);
  /** Start of the active period (inclusive). */
  readonly from = computed(() => this.resolvedWindow().from);
  /** Explicit `to` parameter for the overview request when a custom end date is active. */
  private readonly overviewTo = computed(() =>
    this.dateRangeProblem() === null && this.dateTo().trim() !== '' ? this.to() : undefined,
  );

  /** Source the lists are filtered by: the URL's at first, then the one the admin picks. */
  readonly sourceTeam = linkedSignal(() => this.source() || this.team());

  readonly overviewResource = this.service.overviewResource(
    () => this.from(),
    () => this.overviewTo(),
  );

  private readonly overviewQueryKey = computed(() =>
    JSON.stringify({
      period: this.selectedPeriod(),
      dateFrom: this.dateRangeProblem() === null ? this.dateFrom().trim() : undefined,
      dateTo: this.dateRangeProblem() === null ? this.dateTo().trim() : undefined,
    }),
  );

  // Resource.value() throws while the resource is in error, and a failed reload is routine with
  // the polling: read it only through hasValue(). A reload of the same period, even a failed one,
  // keeps the last data; another period never shows the figures of the previous one.
  private readonly lastOverview = pageOfQuery<IngestionOverview>(
    () => this.overviewQueryKey(),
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

  /** One link per view; the period and the source go with them, so the admin keeps what they chose. */
  readonly views = computed<GenericNavTabItem[]>(() => {
    this.i18n.lang();
    const label = (view: MonitorView): string => this.i18n.t(`${MONITOR_KEY}.views.${view}`);
    return (['sources', 'failures', 'history'] as MonitorView[]).map(view => ({
      id: view,
      label: label(view),
      href: '',
      queryParams: this.queryParams(view),
    }));
  });

  protected readonly help = INGESTION_MONITOR_HELP_TOPICS;

  constructor() {
    // The breadcrumb names the source of the old team route after the "Ingestión" crumb.
    inject(BreadcrumbService).bindPageCrumbs(() => {
      const team = this.team();
      return team ? [{ label: sourceLabel(team, this.i18n) }] : [];
    });
    // The period and the source live in the URL too, so a reload or a shared link opens the same
    // thing. Replacing the entry keeps the back button for the views.
    effect(() => {
      const params = this.queryParams(this.activeView());
      untracked(() => {
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: params,
          replaceUrl: true,
        });
      });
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
    // Twice within the same second, or over the whole history, the start does not move: ask again.
    if (this.from() === before) {
      this.overviewResource.reload();
    }
  }

  protected setPeriod(value: string): void {
    if (value in INGESTION_PERIODS) {
      this.dateFrom.set('');
      this.dateTo.set('');
      this.selectedPeriod.set(value as IngestionPeriodKey);
      this.refresh();
    }
  }

  protected setDateFrom(value: string): void {
    this.dateFrom.set(value);
  }

  protected setDateTo(value: string): void {
    this.dateTo.set(value);
  }

  protected clearCustomDates(): void {
    this.dateFrom.set('');
    this.dateTo.set('');
  }

  /** A source row asks for its failures or its events: that view opens filtered by it. */
  protected onSourceAction(event: { sourceTeam: string; action: SourceAction }): void {
    this.sourceTeam.set(event.sourceTeam);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: this.queryParams(event.action),
    });
  }

  // The defaults (sources, whole history, every source) are left out of the URL.
  private queryParams(view: MonitorView): Record<string, string | null> {
    const period = this.selectedPeriod();
    return {
      view: VIEW_PARAM[view],
      period: period === DEFAULT_INGESTION_PERIOD ? null : period,
      source: this.sourceTeam() || null,
    };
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
