import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';
import {
  REPORT_EXPORT_FORMATS,
  REPORT_EXPORT_OPTIONS,
  ReportExportFormat,
  ReportExportJob,
  ReportExportRequest,
  ReportExportStatus,
  ReportExportType,
  reportExportLabel,
  requiresCourse,
} from '../../services/report-export.models';

/** Badge tone of each export status. */
type StatusTone = 'primary' | 'gold' | 'success' | 'danger' | 'neutral';

/** Readable label and tone of each export status. */
const STATUS_VIEW: Record<ReportExportStatus, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'Pendiente', tone: 'primary' },
  PROCESSING: { label: 'Procesando', tone: 'gold' },
  COMPLETED: { label: 'Listo', tone: 'success' },
  FAILED: { label: 'Falló', tone: 'danger' },
  EXPIRED: { label: 'Vencido', tone: 'neutral' },
};

/**
 * Requests asynchronous exports of the reports (HU09, 09-T2) and lists the
 * ones asked for in this session with their state. It offers the format (#299;
 * only CSV until the backend generates PDF), shows a spinner while a request is
 * sent and a notice with the download link when an export becomes ready.
 * Presentational: the host page sends the requests and downloads the files.
 */
@Component({
  selector: 'app-report-export-panel',
  standalone: true,
  imports: [
    CoursePickerComponent,
    DatePipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericRadioGroup,
    GenericSelect,
    GenericSpinner,
    GenericTitle,
  ],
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

  /** Export that just became ready, shown as a notice with its download link (#299). */
  readonly readyJob = input<ReportExportJob | null>(null);

  /** Names of the courses by id: an export is shown by the name of its course, never by its id. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Emits when the admin closes the ready notice. */
  readonly readyDismissed = output<void>();

  /** Formats offered; the ones the backend does not generate yet are disabled. */
  readonly formats = REPORT_EXPORT_FORMATS;

  /** Report types as options of the select. */
  readonly typeOptions: GenericSelectOption[] = REPORT_EXPORT_OPTIONS.map(option => ({
    value: option.type,
    label: option.label,
  }));

  /**
   * Formats the server generates, as options of the radio group. A format it cannot generate yet is
   * not offered at all, and with a single one left there is nothing to choose: the picker is hidden.
   */
  readonly formatOptions: GenericRadioOption[] = REPORT_EXPORT_FORMATS.filter(
    option => option.available,
  ).map(option => ({ value: option.format, label: option.label }));

  /** Format selected in the form. */
  readonly selectedFormat = signal<ReportExportFormat>('CSV');

  /** Emits the export the admin asked for. */
  readonly exportRequested = output<ReportExportRequest>();

  /** Emits the export the admin wants to download. */
  readonly downloadRequested = output<ReportExportJob>();

  /** Reports offered in the select. */
  readonly options = REPORT_EXPORT_OPTIONS;

  /** Report selected in the form. */
  readonly selectedType = signal<ReportExportType>('COHORT_SUMMARY');

  /** Id of the course picked in the form; empty for the whole platform. */
  readonly courseId = signal('');

  /** Validation message of the course field. */
  readonly courseError = signal<string | null>(null);

  /** Whether the selected report needs a course. */
  readonly courseRequired = computed(() => requiresCourse(this.selectedType()));

  onTypeChange(value: string): void {
    const known = this.options.find(option => option.type === value);
    if (known) {
      this.selectedType.set(known.type);
      this.courseError.set(null);
    }
  }

  onCourseChange(value: string): void {
    this.courseId.set(value);
    this.courseError.set(null);
  }

  /**
   * What the panel says about the course of an export: its name, or the whole platform with none.
   *
   * @param courseId id of the course of the export; null for the whole platform.
   */
  courseLabel(courseId: string | null): string {
    return courseId === null
      ? 'Toda la plataforma'
      : (this.courseNames().get(courseId) ?? 'Curso sin nombre');
  }

  onFormatChange(value: string | undefined): void {
    const known = this.formats.find(option => option.format === value && option.available);
    if (known) {
      this.selectedFormat.set(known.format);
    }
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
      format: this.selectedFormat(),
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
