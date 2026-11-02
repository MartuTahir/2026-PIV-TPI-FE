import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericSkeleton,
  GenericTabItem,
  GenericTabs,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { backofficeErrorText } from '../../../08-resilience-error-api';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';
import {
  defaultPeriodStartIsoDate,
  periodDays as countPeriodDays,
  todayIsoDate,
} from '../../../../utils/date-range.util';
import { formatCount, formatNps, formatPercent } from '../../../../utils/kpi-format.util';
import { ToastService } from '../../../../../../core/services/toast.service';
import { ExportService } from '../../../../../../core/services/export.service';
import {
  DEFAULT_SYSTEM_SETTINGS,
  SystemSettingsService,
} from '../../../../../../core/config/system-settings';
import { REPORT_CONFIG_ERROR_KEYS } from '../../../15-report-builder/data-access/report-config.validation';
import { CsatKpi, CsatKpiStatus, csatKpiStatus } from '../../data-access/csat-kpi.models';
import {
  KpiDashboardService,
  KpiExportRequest,
  kpiExportFileName,
} from '../../data-access/kpi-dashboard.service';
import { KPI_DASHBOARD_HELP_TOPICS } from '../../help-topics';
import { CourseKpiCardComponent } from '../../ui/course-kpi-card/course-kpi-card.component';
import { KpiExportMenuComponent } from '../../ui/kpi-export-menu/kpi-export-menu.component';
import { KpiStatCardComponent } from '../../ui/kpi-stat-card/kpi-stat-card.component';

/** Star keys shown in the distribution, "1" to "5". */
const STAR_KEYS = ['1', '2', '3', '4', '5'];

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
    CourseKpiCardComponent,
    CoursePickerComponent,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericSkeleton,
    GenericTabs,
    GenericTitle,
    HelpHintComponent,
    KpiExportMenuComponent,
    KpiStatCardComponent,
    TPipe,
  ],
  providers: [CourseLookupService],
  templateUrl: './kpi-dashboard-page.component.html',
  styleUrl: './kpi-dashboard-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KpiDashboardPageComponent {
  private readonly service = inject(KpiDashboardService);
  private readonly courses = inject(CourseLookupService);
  private readonly exportService = inject(ExportService);
  private readonly toastService = inject(ToastService);
  private readonly i18n = inject(I18nPort);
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

  /** Star keys of the distribution. */
  readonly stars = STAR_KEYS;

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

  /** Start of the period selector: the last N configured days by default (SYS-05 / S3-24). */
  readonly fromDate = linkedSignal<string, string>({
    source: this.defaultFromDate,
    computation: (defaultFrom, previous) => {
      if (previous && previous.value !== previous.source) {
        return previous.value;
      }
      return defaultFrom;
    },
  });

  /** End of the period selector. */
  readonly toDate = signal<string>(todayIsoDate());

  /** Calendar days of the selected period, both ends included, as the backend counts them. */
  readonly periodDays = computed(() => countPeriodDays(this.fromDate(), this.toDate()));

  /** Validation error message for the selected period, or null when valid. */
  readonly periodError = computed<string | null>(() => {
    this.i18n.lang();
    const limits = this.reportLimits();
    if (!this.fromDate() || !this.toDate()) {
      return this.i18n.t('admin.kpiDashboard.period.missing');
    }
    if (this.toDate() < this.fromDate()) {
      // ISO dates (yyyy-MM-dd) order lexicographically like the calendar.
      return this.i18n.t('admin.kpiDashboard.period.reversed');
    }
    if (this.periodDays() < limits.minDays) {
      return this.i18n.t(REPORT_CONFIG_ERROR_KEYS.PERIOD_TOO_SHORT, {
        min: limits.minDays,
      });
    }
    if (this.periodDays() > limits.maxDays) {
      return this.i18n.t(REPORT_CONFIG_ERROR_KEYS.PERIOD_TOO_LONG, {
        max: limits.maxDays,
      });
    }
    return null;
  });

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
