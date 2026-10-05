/**
 * Report the backend exports asynchronously (HU09, ExportType).
 */
export type ReportExportType = 'COHORT_SUMMARY' | 'TEACHER_PANEL' | 'DYNAMIC_METRICS';

/**
 * Lifecycle of an export job (HU09, ExportStatus).
 */
export type ReportExportStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'EXPIRED';

/**
 * File format of an export (HU09, ExportFormat). The backend only generates CSV so far.
 */
export type ReportExportFormat = 'CSV' | 'PDF';

/**
 * A format offered in the panel; one the backend does not generate yet is shown disabled.
 */
export interface ReportExportFormatOption {
  format: ReportExportFormat;
  label: string;
  available: boolean;
}

/** Formats of the panel, the available ones first. */
export const REPORT_EXPORT_FORMATS: readonly ReportExportFormatOption[] = [
  { format: 'CSV', label: 'CSV', available: true },
  { format: 'PDF', label: 'PDF', available: false },
];

/**
 * Export job as the Backoffice returns it (ExportJobResponseDto).
 */
export interface ReportExportJob {
  jobId: string;
  status: ReportExportStatus;
  exportType: ReportExportType;
  format: ReportExportFormat;
  courseId: string | null;
  downloadUrl: string | null;
  expiresAt: string | null;
  createdAt: string | null;
  completedAt: string | null;
  errorMessage: string | null;
}

/**
 * What the admin asks to export; the course is required by some reports.
 */
export interface ReportExportRequest {
  exportType: ReportExportType;
  courseId?: string;
  /** CSV when absent. */
  format?: ReportExportFormat;
}

/**
 * A report the admin can export, with its label and whether it needs a course.
 */
export interface ReportExportOption {
  type: ReportExportType;
  label: string;
  requiresCourse: boolean;
}

/**
 * Reports offered in the export panel. Cohort and teacher panel are per course
 * (the backend answers 400 without one); dynamic metrics without a course
 * cover the whole platform.
 */
export const REPORT_EXPORT_OPTIONS: readonly ReportExportOption[] = [
  { type: 'COHORT_SUMMARY', label: 'Resumen de cohorte', requiresCourse: true },
  { type: 'TEACHER_PANEL', label: 'Panel docente', requiresCourse: true },
  { type: 'DYNAMIC_METRICS', label: 'Métricas dinámicas', requiresCourse: false },
];

/**
 * Whether a report needs a course to be exported.
 *
 * @param type the report type
 * @returns true for the per-course reports
 */
export function requiresCourse(type: ReportExportType): boolean {
  return REPORT_EXPORT_OPTIONS.find(option => option.type === type)?.requiresCourse ?? false;
}

/**
 * Readable label of a report type.
 *
 * @param type the report type
 * @returns its label, or the type itself when unknown
 */
export function reportExportLabel(type: ReportExportType): string {
  return REPORT_EXPORT_OPTIONS.find(option => option.type === type)?.label ?? type;
}

/**
 * Whether a job reached a state that will not change by itself.
 *
 * @param status the job status
 * @returns true for COMPLETED, FAILED and EXPIRED
 */
export function isTerminalExportStatus(status: ReportExportStatus): boolean {
  return status === 'COMPLETED' || status === 'FAILED' || status === 'EXPIRED';
}

/**
 * File name of a downloaded export, e.g. `resumen-de-cohorte-CURS-2W2.csv`.
 *
 * @param job the export job
 * @returns the file name
 */
export function reportExportFileName(job: ReportExportJob): string {
  const report = reportExportLabel(job.exportType)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '-');
  return `${report}-${job.courseId ?? 'plataforma'}.${job.format.toLowerCase()}`;
}
