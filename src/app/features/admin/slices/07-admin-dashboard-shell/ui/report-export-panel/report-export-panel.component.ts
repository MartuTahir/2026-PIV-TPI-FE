import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericBadge, GenericButton, GenericCallout, GenericCard } from '@2026-p4-fe/ui';

import {
  REPORT_EXPORT_OPTIONS,
  ReportExportJob,
  ReportExportRequest,
  ReportExportStatus,
  ReportExportType,
  reportExportLabel,
  requiresCourse,
} from '../../services/report-export.models';

/** Badge tone of each export status. */
type StatusTone = 'cyan' | 'gold' | 'green' | 'red' | 'neutral';

/** Readable label and tone of each export status. */
const STATUS_VIEW: Record<ReportExportStatus, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'Pendiente', tone: 'cyan' },
  PROCESSING: { label: 'Procesando', tone: 'gold' },
  COMPLETED: { label: 'Listo', tone: 'green' },
  FAILED: { label: 'Falló', tone: 'red' },
  EXPIRED: { label: 'Vencido', tone: 'neutral' },
};

/**
 * Requests asynchronous CSV exports of the reports (HU09, 09-T2) and lists the
 * ones asked for in this session with their state. Presentational: the host
 * page sends the requests and downloads the files.
 */
@Component({
  selector: 'app-report-export-panel',
  standalone: true,
  imports: [DatePipe, GenericBadge, GenericButton, GenericCallout, GenericCard],
  templateUrl: './report-export-panel.component.html',
  styleUrl: './report-export-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportExportPanelComponent {
  /** Exports requested in this session, newest first. */
  readonly jobs = input<ReportExportJob[]>([]);

  /** True while a request is being sent. */
  readonly submitting = input(false);

  /** Id of the export being downloaded, if any. */
  readonly downloadingJobId = input<string | null>(null);

  /** Last error of a request or a download. */
  readonly error = input<string | null>(null);

  /** Emits the export the admin asked for. */
  readonly exportRequested = output<ReportExportRequest>();

  /** Emits the export the admin wants to download. */
  readonly downloadRequested = output<ReportExportJob>();

  /** Reports offered in the select. */
  readonly options = REPORT_EXPORT_OPTIONS;

  /** Report selected in the form. */
  readonly selectedType = signal<ReportExportType>('COHORT_SUMMARY');

  /** Course typed in the form. */
  readonly courseId = signal('');

  /** Validation message of the course field. */
  readonly courseError = signal<string | null>(null);

  /** Whether the selected report needs a course. */
  readonly courseRequired = computed(() => requiresCourse(this.selectedType()));

  onTypeChange(event: Event): void {
    this.selectedType.set((event.target as HTMLSelectElement).value as ReportExportType);
    this.courseError.set(null);
  }

  onCourseInput(event: Event): void {
    this.courseId.set((event.target as HTMLInputElement).value);
    this.courseError.set(null);
  }

  /**
   * Emits the export request; a per-course report without a course is not sent.
   */
  submit(): void {
    if (this.submitting()) {
      return;
    }
    const courseId = this.courseId().trim();
    if (this.courseRequired() && !courseId) {
      this.courseError.set('El curso es obligatorio para este reporte.');
      return;
    }
    this.exportRequested.emit({
      exportType: this.selectedType(),
      ...(courseId ? { courseId } : {}),
    });
  }

  /**
   * Asks the host page to download a completed export.
   *
   * @param job the export job
   */
  download(job: ReportExportJob): void {
    if (job.status === 'COMPLETED' && this.downloadingJobId() === null) {
      this.downloadRequested.emit(job);
    }
  }

  reportLabel(job: ReportExportJob): string {
    return reportExportLabel(job.exportType);
  }

  statusLabel(job: ReportExportJob): string {
    return STATUS_VIEW[job.status].label;
  }

  statusTone(job: ReportExportJob): StatusTone {
    return STATUS_VIEW[job.status].tone;
  }
}
