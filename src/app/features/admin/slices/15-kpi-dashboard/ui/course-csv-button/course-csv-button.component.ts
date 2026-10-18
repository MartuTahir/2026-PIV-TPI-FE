import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { GenericButton } from '@2026-p4-fe/ui';

import { ToastService } from '../../../../../../core/services/toast.service';
import { ExportService } from '../../../07-admin-dashboard-shell/services/export.service';
import { KpiDashboardService, courseKpiCsvFileName } from '../../data-access/kpi-dashboard.service';

/**
 * Button to download a course's KPI report as a CSV file (HU22 / S3-26).
 *
 * It manages its own downloading state, disables itself while in flight or when the
 * period / course is invalid, and saves the resulting CSV blob via {@link ExportService}.
 */
@Component({
  selector: 'app-course-csv-button',
  standalone: true,
  imports: [GenericButton],
  template: `
    <generic-button
      [variant]="variant()"
      [size]="size()"
      [disabled]="isDisabled()"
      (click)="download()"
    >
      {{ label() }}
    </generic-button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCsvButtonComponent {
  private readonly kpiService = inject(KpiDashboardService);
  private readonly exportService = inject(ExportService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  /** Identifier of the course to download KPIs for. */
  readonly courseId = input<string | null | undefined>(undefined);

  /** Whether the download is blocked externally (e.g. invalid date range, SYS-05). */
  readonly disabled = input(false);

  /** Optional start date of the period (ISO date string, e.g. "2026-09-18"). */
  readonly from = input<string | undefined>(undefined);

  /** Optional end date of the period (ISO date string, e.g. "2026-10-18"). */
  readonly to = input<string | undefined>(undefined);

  /** Optional custom file name for the downloaded file. */
  readonly filename = input<string | undefined>(undefined);

  /** Visual variant of the button. */
  readonly variant = input<
    'primary' | 'secondary' | 'gold' | 'success' | 'danger' | 'ghost' | 'quiet' | 'link'
  >('secondary');

  /** Size of the button. */
  readonly size = input<'sm' | 'md' | 'lg'>('md');

  /** Emitted when the CSV download request is sent to the backend. */
  readonly downloadStarted = output<string>();

  /** Emitted when the CSV blob has been received and saved. */
  readonly downloadCompleted = output<Blob>();

  /** Emitted when the CSV download request fails. */
  readonly downloadFailed = output<unknown>();

  /** Whether a CSV download request is currently in progress. */
  readonly downloading = signal(false);

  /** Whether the button should be disabled for user interaction. */
  readonly isDisabled = computed(
    () => this.disabled() || this.downloading() || !this.courseId()?.trim(),
  );

  /** Text label displayed on the button. */
  readonly label = computed(() => (this.downloading() ? 'Descargando...' : 'Descargar CSV'));

  /**
   * Triggers the course KPI CSV download.
   */
  download(): void {
    const id = this.courseId()?.trim();
    if (this.isDisabled() || !id) {
      return;
    }

    this.downloading.set(true);
    this.downloadStarted.emit(id);

    const fromDate = this.from();
    const toDate = this.to();
    const dateRange = fromDate || toDate ? { from: fromDate, to: toDate } : undefined;

    this.kpiService
      .downloadCourseKpisCsv(id, dateRange)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob => {
          this.downloading.set(false);
          const name = this.filename()?.trim() ?? courseKpiCsvFileName(id);
          this.exportService.saveBlob(blob, name);
          this.toastService.success('Reporte descargado', `Se descargó el CSV del curso ${id}`);
          this.downloadCompleted.emit(blob);
        },
        error: error => {
          this.downloading.set(false);
          this.toastService.error('Error al descargar', 'No se pudo descargar el reporte CSV');
          this.downloadFailed.emit(error);
        },
      });
  }
}
