import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericButton,
  GenericCallout,
  GenericChartPoint,
  GenericEmptyState,
  GenericInput,
  GenericSkeleton,
  GenericTabItem,
  GenericTabs,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTablePaginationLabels,
  GenericTableRow,
  GenericTitle,
  GenericSubtitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../../../../core/utils/persisted-view-mode.util';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { DashboardAccessibleChartComponent } from '../../../../../dashboard/ui/dashboard-accessible-chart/dashboard-accessible-chart.component';
import { backofficeErrorText } from '../../../08-resilience-error-api';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { CourseLookupService, isCohortId } from '../../../../data-access/course-lookup.service';
import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';
import {
  PERIOD_TOO_LONG_KEY,
  PERIOD_TOO_SHORT_KEY,
  createLinkedDateRange,
  defaultPeriodStartIsoDate,
  periodDays as countPeriodDays,
  todayIsoDate,
  validatePeriodBounds,
} from '../../../../utils/date-range.util';
import { formatCount, formatNps, formatPercent } from '../../../../utils/kpi-format.util';
import { ToastService } from '../../../../../../core/services/toast.service';
import { ExportService } from '../../../../../../core/services/export.service';
import {
  DEFAULT_SYSTEM_SETTINGS,
  SystemSettingsService,
} from '../../../../../../core/config/system-settings';
import { CsatKpi, CsatKpiStatus, NpsKpi, csatKpiStatus } from '../../data-access/csat-kpi.models';
import {
  KpiDashboardService,
  KpiExportRequest,
  kpiExportFileName,
} from '../../data-access/kpi-dashboard.service';
import { SURVEY_COMMENTS_ENABLED } from '../../data-access/survey-comments.flag';
import { KPI_DASHBOARD_HELP_TOPICS } from '../../help-topics';
import { CourseKpiCardComponent } from '../../ui/course-kpi-card/course-kpi-card.component';
import { KpiExportMenuComponent } from '../../ui/kpi-export-menu/kpi-export-menu.component';
import { KpiStatCardComponent } from '../../ui/kpi-stat-card/kpi-stat-card.component';
import { SurveyCommentsBlockComponent } from '../survey-comments-block/survey-comments-block.component';

/** Star keys shown in the distribution, "1" to "5". */
const STAR_KEYS = ['1', '2', '3', '4', '5'];

/** Height in pixels of the charts: without it the kit stretches them to the width of the page. */
const CHART_HEIGHT = 240;

/** NPS scores of each group, as the Backoffice counts them: promoters 9-10, passives 7-8, detractors 1-6. */
const NPS_PROMOTER_SCORES = ['9', '10'];
const NPS_PASSIVE_SCORES = ['7', '8'];
const NPS_DETRACTOR_SCORES = ['1', '2', '3', '4', '5', '6'];

/** Answers of a group of NPS scores; a score nobody gave counts as zero. */
const countScores = (distribution: Partial<Record<string, number>>, scores: string[]): number =>
  scores.reduce((total, score) => total + (distribution[score] ?? 0), 0);

/** Tabs of the page: the consolidated view and one card per course (HU22 / S3-25). */
export type KpiTab = 'general' | 'courses';

/** Ids of the tabs, in order; each one has its label under `admin.kpiDashboard.tabs`. */
const KPI_TAB_IDS: readonly KpiTab[] = ['general', 'courses'];

/**
 * KPI dashboard page (HU13 / #322, HU22 / S3-25 and S3-26): the CSAT cards with the
 * sample-insufficient and course-close warnings, plus the per-star distribution and the
 * "Descargar" menu (CSV, PDF, Excel) of the course on screen or of the whole platform. The
 * "General" tab shows the consolidated ones of the platform until the admin picks a course by
 * its name, which shows that course's; the "Cursos" tab shows one card per course. Data comes
 * from the Backoffice platform endpoint, which already answers one entry per course.
 */
@Component({
  selector: 'app-kpi-dashboard-page',
  imports: [
    GenericSubtitle,
    CourseKpiCardComponent,
    CoursePickerComponent,
    DashboardAccessibleChartComponent,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTabs,
    GenericTitle,
    GenericViewToggle,
    HelpHintComponent,
    KpiExportMenuComponent,
    KpiStatCardComponent,
    SurveyCommentsBlockComponent,
    TPipe,
  ],
  providers: [CourseLookupService],
  templateUrl: './kpi-dashboard-page.component.html',
  styleUrl: './kpi-dashboard-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KpiDashboardPageComponent {
  private readonly commentsEnabled = inject(SURVEY_COMMENTS_ENABLED);
  private readonly service = inject(KpiDashboardService);
  private readonly courses = inject(CourseLookupService);
  private readonly exportService = inject(ExportService);
  private readonly toastService = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  readonly coursesViewMode = signal<ViewMode>(
    readPersistedViewMode('tpi.view.admin.kpiCourses', 'cards'),
  );

  readonly coursePageSizeOptions = [10, 20, 30, 50, 100];

  readonly coursePaginationLabels = computed<GenericTablePaginationLabels>(() => {
    this.i18n.lang();
    const t = (key: string): string => this.i18n.t(`common.pagination.${key}`);
    return {
      noun: this.i18n.t('admin.kpiDashboard.tabs.courses').toLowerCase(),
      showingLabel: t('showing'),
      ofLabel: t('of'),
      pageSizeLabel: t('pageSize'),
      navLabel: t('nav'),
      previousLabel: t('previous'),
      nextLabel: t('next'),
      pageLabel: t('page'),
    };
  });

  readonly courseTableColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'course', header: this.i18n.t('admin.kpiDashboard.courseFilter'), sortable: true },
      {
        key: 'satisfaction',
        header: this.i18n.t('admin.kpiDashboard.kpi.satisfaction.label'),
        sortable: true,
      },
      {
        key: 'detractors',
        header: this.i18n.t('admin.kpiDashboard.kpi.detractors.label'),
        sortable: true,
      },
      {
        key: 'responses',
        header: this.i18n.t('admin.kpiDashboard.kpi.responses.label'),
        sortable: true,
      },
      {
        key: 'abstentions',
        header: this.i18n.t('admin.kpiDashboard.kpi.abstentions.label'),
        sortable: true,
      },
      { key: 'nps', header: this.i18n.t('admin.kpiDashboard.kpi.nps.label'), sortable: true },
      {
        key: 'participation',
        header: this.i18n.t('admin.kpiDashboard.kpi.participation.label'),
        sortable: true,
      },
      {
        key: 'actions',
        header: this.i18n.t('admin.alerts.thresholdTable.actions'),
        align: 'right',
      },
    ];
  });

  readonly courseTableRows = computed<GenericTableRow[]>(() =>
    this.courseKpis().map(entry => {
      const status = csatKpiStatus(entry);
      const baseName =
        this.courseName(entry.courseId) || this.i18n.t('admin.courseCatalog.unnamed');
      const statusNote =
        status === 'INSUFFICIENT_SAMPLE'
          ? this.i18n.t('admin.kpiDashboard.card.insufficientSample')
          : status === 'AVAILABLE_AFTER_COURSE_CLOSE'
            ? this.i18n.t('admin.kpiDashboard.card.availableAfterClose')
            : '';
      return {
        id: entry.courseId,
        course: statusNote ? `${baseName} (${statusNote})` : baseName,
        satisfaction: formatPercent(entry.satisfiedPct),
        detractors: formatPercent(entry.detractorPct),
        responses: entry.responses.toString(),
        abstentions: formatCount(entry.abstentions),
        nps: formatNps(entry.nps?.score),
        participation: formatPercent(entry.participation?.ratePct),
        actions: '',
      };
    }),
  );

  setCoursesViewMode(mode: ViewMode): void {
    this.coursesViewMode.set(mode);
    persistViewMode('tpi.view.admin.kpiCourses', mode);
  }
  private readonly destroyRef = inject(DestroyRef);
  private readonly systemSettings = inject(SystemSettingsService, { optional: true });

  /** Help of the heading of the page and of the distribution. */
  protected readonly help = KPI_DASHBOARD_HELP_TOPICS;

  readonly reportLimits = computed(
    () => this.systemSettings?.settings().reportLimits ?? DEFAULT_SYSTEM_SETTINGS.reportLimits,
  );

  private readonly defaultFromDate = computed(() =>
    defaultPeriodStartIsoDate(new Date(), this.reportLimits().defaultDays),
  );

  private readonly defaultRange = computed(() => ({
    from: this.defaultFromDate(),
    to: todayIsoDate(),
  }));

  private readonly dateRange = createLinkedDateRange(this.defaultRange);

  /** Star keys of the distribution. */
  readonly stars = STAR_KEYS;

  /** Height of the star chart and of the NPS chart. */
  protected readonly chartHeight = CHART_HEIGHT;

  /** Formatters of the KPI values, shared with the course cards. */
  readonly formatPercent = formatPercent;
  readonly formatCount = formatCount;
  readonly formatNps = formatNps;

  /** Tabs of the page, named in the language on screen. */
  readonly tabs = computed<GenericTabItem[]>(() =>
    KPI_TAB_IDS.map(id => ({ id, label: this.i18n.t(`admin.kpiDashboard.tabs.${id}`) })),
  );

  /** Tab on screen: the page opens on the consolidated KPIs. */
  readonly activeTab = signal<KpiTab>('general');

  /** The KPIs of each course, one card each in the "Cursos" tab. */
  readonly courseKpis = this.service.courseKpis;

  /** Id of the course picked; empty for the whole platform. */
  readonly course = signal('');

  /** Ids of the courses that have KPIs, which the picker offers. */
  readonly courseIds = computed(() =>
    this.service
      .courseKpis()
      .map(entry => entry.courseId)
      .filter((id): id is string => id !== null),
  );

  /** Course the "General" menu downloads: the one picked, or null for the whole platform. */
  readonly generalExportCourseId = computed(() => (this.course() === '' ? null : this.course()));

  /** Whether the file of the "General" menu is the one on its way, not a card's. */
  readonly generalDownloading = computed(
    () => this.isDownloading() && this.downloadingCourseId() === this.generalExportCourseId(),
  );

  /** CSAT KPIs on screen: the ones of the course picked, or the consolidated ones of the platform. */
  readonly kpi = computed<CsatKpi | null>(() => {
    const course = this.course();
    return course === ''
      ? this.service.kpi()
      : (this.service.courseKpis().find(entry => entry.courseId === course) ?? null);
  });

  /** Points of the star chart, one per star, with the same labels as the text list under it. */
  readonly starChartPoints = computed<GenericChartPoint[]>(() => {
    const distribution = this.kpi()?.distribution ?? {};
    // `lang()` makes the labels follow the language, which `t()` alone does not.
    this.i18n.lang();
    return STAR_KEYS.map(star => ({
      label: this.i18n.t(
        star === '1'
          ? 'admin.kpiDashboard.distribution.oneStar'
          : 'admin.kpiDashboard.distribution.stars',
        { count: star },
      ),
      value: distribution[star] ?? 0,
    }));
  });

  /**
   * Points of the NPS donut, in answers: the donut writes the sum of its points in the center, so
   * counts show the real total, where rounded shares would add up to 99.9 %. Empty while any share
   * is hidden, so no chart shows partial data.
   */
  readonly npsChartPoints = computed<GenericChartPoint[]>(() => {
    const nps: Partial<NpsKpi> = this.kpi()?.nps ?? {};
    const {
      promotersPct = null,
      passivesPct = null,
      detractorsPct = null,
      distribution = {},
    } = nps;
    this.i18n.lang();
    if (promotersPct === null || passivesPct === null || detractorsPct === null) {
      return [];
    }
    return [
      {
        label: this.i18n.t('admin.kpiDashboard.npsChart.promoters'),
        value: countScores(distribution, NPS_PROMOTER_SCORES),
      },
      {
        label: this.i18n.t('admin.kpiDashboard.npsChart.passives'),
        value: countScores(distribution, NPS_PASSIVE_SCORES),
      },
      {
        label: this.i18n.t('admin.kpiDashboard.npsChart.detractors'),
        value: countScores(distribution, NPS_DETRACTOR_SCORES),
      },
    ];
  });

  /** Start of the period selector: the last N configured days by default (SYS-05 / S3-24). */
  readonly fromDate = this.dateRange.from;

  /** End of the period selector. */
  readonly toDate = this.dateRange.to;

  /** Calendar days of the selected period, both ends included, as the backend counts them. */
  readonly periodDays = computed(() => countPeriodDays(this.fromDate(), this.toDate()));

  /** Validation error message for the selected period, or null when valid. */
  readonly periodError = computed<string | null>(() => {
    this.i18n.lang();
    const limits = this.reportLimits();
    const from = this.fromDate();
    const to = this.toDate();
    if (!from || !to) {
      return this.i18n.t('admin.kpiDashboard.period.missing');
    }
    if (to < from) {
      // ISO dates (yyyy-MM-dd) order lexicographically like the calendar.
      return this.i18n.t('admin.kpiDashboard.period.reversed');
    }
    const violation = validatePeriodBounds(from, to, limits);
    if (violation === 'PERIOD_TOO_SHORT') {
      return this.i18n.t(PERIOD_TOO_SHORT_KEY, {
        min: limits.minDays,
      });
    }
    if (violation === 'PERIOD_TOO_LONG') {
      return this.i18n.t(PERIOD_TOO_LONG_KEY, {
        max: limits.maxDays,
      });
    }
    return null;
  });

  /** Restores the date range to the configured SYS-05 default reporting period. */
  resetDates(): void {
    this.dateRange.reset();
  }

  /** Whether the current date range is invalid. */
  readonly isPeriodInvalid = computed(() => this.periodError() !== null);

  /** Whether a KPI file is being downloaded. */
  readonly isDownloading = signal(false);

  /** Course whose file is being downloaded, so only its card says so; null for none or the platform. */
  readonly downloadingCourseId = signal<string | null>(null);

  /** Whether the platform KPIs are loading. */
  readonly isLoading = this.service.platformKpis.isLoading;

  /** Load failure of the platform KPIs. */
  readonly loadError = this.service.platformKpis.error;
  /** Why the KPIs could not be read and what to do, in the user's language (never the server text). */
  readonly loadErrorReason = computed(() => {
    this.i18n.lang();
    const error = this.loadError();
    return error ? backofficeErrorText(error, this.i18n).message : '';
  });

  /** Why the values on screen are shown or hidden; null while there is no KPI. */
  readonly status = computed<CsatKpiStatus | null>(() => {
    const kpi = this.kpi();
    return kpi ? csatKpiStatus(kpi) : null;
  });

  /** Whether no survey reached the Backoffice yet: there is nothing to show, not even zeros. */
  readonly noData = computed(() => this.status() === 'NO_DATA');

  /** Whether the answers are below the PAR-18 threshold. */
  readonly insufficientSample = computed(() => this.status() === 'INSUFFICIENT_SAMPLE');

  /** Whether the scores are only visible after the course closes. */
  readonly availableAfterCourseClose = computed(
    () => this.status() === 'AVAILABLE_AFTER_COURSE_CLOSE',
  );

  /**
   * Cohort whose open comments are shown: the course picked, when it is a cohort id (T02 reads a
   * cohort by UUID only) and its values are visible. T02 would answer an empty page otherwise, so
   * the block is not offered at all while the sample is short or the survey is still open, nor while
   * the {@link SURVEY_COMMENTS_ENABLED} flag is off (then nothing is asked of T02).
   */
  protected readonly commentsCohortId = computed<string | null>(() => {
    const id = this.course();
    return this.commentsEnabled && id !== '' && isCohortId(id) && this.status() === 'AVAILABLE'
      ? id
      : null;
  });

  constructor() {
    // The picker names each course: ask for the names of the ones that have KPIs.
    effect(() => this.courses.request(this.courseIds()));
  }

  /**
   * Switches the tab on screen; an id that is not a tab of the page is ignored.
   *
   * @param id the id of the tab the user picked.
   */
  selectTab(id: string): void {
    if (id === 'general' || id === 'courses') {
      this.activeTab.set(id);
    }
  }

  /**
   * Name the card of a course shows: the one the lookup gives, never a piece of the id.
   *
   * @param courseId the course the card belongs to, or null.
   * @returns the readable name, or an unnamed-course text while it is unknown.
   */
  courseName(courseId: string | null): string {
    return this.courses.label(courseId ?? '');
  }

  /**
   * Downloads the KPIs of a course, or of the platform, in the format picked (HU22). The KPIs
   * have no period, so the period selector neither travels nor blocks the download.
   *
   * @param request the course (null for the platform) and the format.
   */
  downloadExport(request: KpiExportRequest): void {
    if (this.isDownloading()) {
      return;
    }
    // A blank course id downloads the platform, like a null one.
    const courseId =
      request.courseId === null || request.courseId.trim() === '' ? null : request.courseId.trim();
    this.isDownloading.set(true);
    this.downloadingCourseId.set(courseId);

    const filename = kpiExportFileName(
      courseId === null ? 'platform' : 'course',
      request.format,
      new Date(),
    );
    const target =
      courseId === null
        ? this.i18n.t('admin.kpiDashboard.export.platformName')
        : this.courseName(courseId);

    this.service
      .downloadKpisExport(courseId, request.format)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob => {
          if (!blob || blob.size === 0) {
            this.finishDownload();
            this.downloadFailed('emptyFile');
            return;
          }

          // An error answered as JSON is not a file.
          if (blob.type.includes('application/json') || blob.type.includes('text/json')) {
            this.finishDownload();
            this.downloadFailed('notFile');
            return;
          }

          try {
            this.exportService.saveBlob(blob, filename);
            this.toastService.success(
              this.i18n.t('admin.kpiDashboard.toast.downloaded.title'),
              this.i18n.t('admin.kpiDashboard.toast.downloaded.body', { course: target }),
            );
          } catch {
            this.toastService.error(
              this.i18n.t('admin.kpiDashboard.toast.saveFailed.title'),
              this.i18n.t('admin.kpiDashboard.toast.saveFailed.body'),
            );
          } finally {
            this.finishDownload();
          }
        },
        error: () => {
          this.finishDownload();
          this.downloadFailed('requestFailed');
        },
      });
  }

  /**
   * Retries the platform KPIs load after a failure.
   */
  reload(): void {
    this.service.platformKpis.reload();
  }

  /**
   * Tells the user that the file could not be downloaded.
   *
   * @param reason which failure it was; its text lives under `admin.kpiDashboard.toast.downloadFailed`.
   */
  private downloadFailed(reason: 'emptyFile' | 'notFile' | 'requestFailed'): void {
    this.toastService.error(
      this.i18n.t('admin.kpiDashboard.toast.downloadFailed.title'),
      this.i18n.t(`admin.kpiDashboard.toast.downloadFailed.${reason}`),
    );
  }

  /**
   * Ends the download in course: every download menu is free again.
   */
  private finishDownload(): void {
    this.isDownloading.set(false);
    this.downloadingCourseId.set(null);
  }
}
