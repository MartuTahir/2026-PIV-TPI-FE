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
  GenericEmptyState,
  GenericInput,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';
import { ToastService } from '../../../../../../core/services/toast.service';
import { ExportService } from '../../../07-admin-dashboard-shell/services/export.service';
import { CsatKpi } from '../../data-access/csat-kpi.models';
import { KpiDashboardService, courseKpiCsvFileName } from '../../data-access/kpi-dashboard.service';
import {
  CourseCsvButtonComponent,
  CourseCsvDownloadRequest,
} from '../../ui/course-csv-button/course-csv-button.component';
import { KpiStatCardComponent } from '../../ui/kpi-stat-card/kpi-stat-card.component';

/** Star keys shown in the distribution, "1" to "5". */
const STAR_KEYS = ['1', '2', '3', '4', '5'];

/**
 * Returns ISO date string (YYYY-MM-DD) for a Date object.
 */
function toIsoDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Default date range: 30 days up to today (HU22 / SYS-05).
 */
export function defaultKpiDateRange(): { from: string; to: string } {
  const today = new Date();
  const past = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
  return {
    from: toIsoDateString(past),
    to: toIsoDateString(today),
  };
}

/**
 * Calculates calendar days between two ISO date strings (inclusive difference).
 */
export function calculateDateDifferenceDays(
  fromStr: string | null | undefined,
  toStr: string | null | undefined,
): number {
  if (!fromStr || !toStr) {
    return 0;
  }
  const fromTime = new Date(fromStr).getTime();
  const toTime = new Date(toStr).getTime();
  if (isNaN(fromTime) || isNaN(toTime) || toTime < fromTime) {
    return -1;
  }
  return Math.round((toTime - fromTime) / (1000 * 60 * 60 * 24));
}

/**
 * KPI dashboard page (HU13 / #322, HU22 / S3-26): the CSAT cards with the sample-insufficient
 * and course-close warnings, plus the per-star distribution and course CSV export action.
 * They are the consolidated ones of the platform until the admin picks a course by its name,
 * which shows that course's. Data comes from the Backoffice platform endpoint, which already
 * answers one entry per course.
 */
@Component({
  selector: 'app-kpi-dashboard-page',
  imports: [
    CourseCsvButtonComponent,
    CoursePickerComponent,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericSpinner,
    GenericTitle,
    KpiStatCardComponent,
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
  private readonly destroyRef = inject(DestroyRef);

  /** Star keys of the distribution. */
  readonly stars = STAR_KEYS;

  /** Id of the course picked; empty for the whole platform. */
  readonly course = signal('');

  /** Ids of the courses that have KPIs, which the picker offers. */
  readonly courseIds = computed(() =>
    this.service
      .courseKpis()
      .map(entry => entry.courseId)
      .filter((id): id is string => id !== null),
  );

  /** CSAT KPIs on screen: the ones of the course picked, or the consolidated ones of the platform. */
  readonly kpi = computed<CsatKpi | null>(() => {
    const course = this.course();
    return course === ''
      ? this.service.kpi()
      : (this.service.courseKpis().find(entry => entry.courseId === course) ?? null);
  });

  /** Course currently selected for CSV download; defaults to the picked course or the first available course. */
  readonly selectedCourseId = signal<string | null>(null);

  /** Active course ID for CSV download (HU22 / S3-26). */
  readonly activeCourseId = computed(
    () =>
      (this.course() !== '' ? this.course() : null) ??
      this.selectedCourseId() ??
      this.courseIds()[0] ??
      null,
  );

  /** Initial 30-day default period (HU22 / SYS-05). */
  private readonly initialDateRange = defaultKpiDateRange();

  /** Start date filter for CSV export. */
  readonly fromDate = signal<string>(this.initialDateRange.from);

  /** End date filter for CSV export. */
  readonly toDate = signal<string>(this.initialDateRange.to);

  /** Difference in calendar days for the selected period. */
  readonly periodDays = computed(() => calculateDateDifferenceDays(this.fromDate(), this.toDate()));

  /** Validation error message for the selected period, or null when valid. */
  readonly periodError = computed<string | null>(() => {
    if (!this.fromDate() || !this.toDate()) {
      return 'Debe ingresar las fechas Desde y Hasta.';
    }
    const days = this.periodDays();
    if (days < 0) {
      return 'La fecha Desde no puede ser posterior a la fecha Hasta.';
    }
    if (days < 7) {
      return 'El período mínimo es de 7 días (SYS-05).';
    }
    return null;
  });

  /** Whether the current date range is invalid (SYS-05). */
  readonly isPeriodInvalid = computed(() => this.periodError() !== null);

  /** Whether a CSV download request is currently executing. */
  readonly isDownloading = signal(false);

  /** Whether the platform KPIs are loading. */
  readonly isLoading = this.service.platformKpis.isLoading;

  /** Load failure of the platform KPIs. */
  readonly loadError = this.service.platformKpis.error;

  /** Whether the answers are below the PAR-18 threshold. */
  readonly insufficientSample = computed(() => this.kpi()?.insufficientSample ?? false);

  /** Whether the scores are only visible after the course closes. */
  readonly availableAfterCourseClose = computed(
    () => this.kpi()?.availableAfterCourseClose ?? false,
  );

  constructor() {
    // The picker names each course: ask for the names of the ones that have KPIs.
    effect(() => this.courses.request(this.courseIds()));
  }

  /**
   * Handles course KPI CSV download request.
   *
   * @param request optional parameters from the button event
   */
  downloadCourseCsv(request?: CourseCsvDownloadRequest): void {
    let courseId = this.activeCourseId()?.trim() ?? null;
    const reqCourseId = request?.courseId?.trim();
    if (reqCourseId && reqCourseId.length > 0) {
      courseId = reqCourseId;
    }

    if (!courseId || this.isDownloading() || this.isPeriodInvalid()) {
      return;
    }

    this.isDownloading.set(true);

    const fromDate = request?.from ?? this.fromDate();
    const toDate = request?.to ?? this.toDate();
    const dateRange = fromDate || toDate ? { from: fromDate, to: toDate } : undefined;

    let filename = courseKpiCsvFileName(courseId);
    const customFilename = request?.filename?.trim();
    if (customFilename && customFilename.length > 0) {
      filename = customFilename;
    }

    this.service
      .downloadCourseKpisCsv(courseId, dateRange)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob => {
          if (!blob || blob.size === 0) {
            this.isDownloading.set(false);
            this.toastService.error('Error al descargar', 'El reporte CSV está vacío.');
            return;
          }

          if (blob.type.includes('application/json') || blob.type.includes('text/json')) {
            this.isDownloading.set(false);
            this.toastService.error('Error al descargar', 'No se pudo generar el reporte CSV.');
            return;
          }

          try {
            this.exportService.saveBlob(blob, filename);
            this.toastService.success(
              'Reporte descargado',
              `Se descargó el CSV del curso ${courseId}`,
            );
          } catch {
            this.toastService.error(
              'Error al guardar',
              'No se pudo guardar el archivo en el navegador.',
            );
          } finally {
            this.isDownloading.set(false);
          }
        },
        error: () => {
          this.isDownloading.set(false);
          this.toastService.error('Error al descargar', 'No se pudo descargar el reporte CSV');
        },
      });
  }

  /**
   * Formats a percentage for a card.
   *
   * @param value the percentage or null when not shown.
   * @returns the formatted percentage or an em dash.
   */
  formatPercent(value: number | null): string {
    return value == null ? '–' : `${value.toFixed(1)} %`;
  }

  /**
   * Retries the platform KPIs load after a failure.
   */
  reload(): void {
    this.service.platformKpis.reload();
  }

  /**
   * Formats a count for a card.
   *
   * @param value the count or null while hidden.
   * @returns the formatted count or an em dash.
   */
  formatCount(value: number | null): string {
    return value == null ? '–' : value.toString();
  }
}
