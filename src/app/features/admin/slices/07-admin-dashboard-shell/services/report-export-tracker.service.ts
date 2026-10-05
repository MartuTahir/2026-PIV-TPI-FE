import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ToastService } from '../../../../../core/services/toast.service';

import { ExportService } from './export.service';
import {
  ReportExportJob,
  ReportExportRequest,
  reportExportFileName,
  reportExportLabel,
} from './report-export.models';
import { ReportExportService } from './report-export.service';

/**
 * Exports requested in this session, followed until they end (HU09, 09-T2).
 * The backend has no listing endpoint, so the list lives only while the page
 * is open. Provided by the page that shows it, so leaving the page stops
 * every follow-up.
 */
@Injectable()
export class ReportExportTracker {
  private readonly api = inject(ReportExportService);
  private readonly files = inject(ExportService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Last export that became ready, until it is downloaded or dismissed. The panel shows it as a
   * notice with its download link (#299), so the admin learns it is ready without watching the list.
   */
  readonly readyJob = signal<ReportExportJob | null>(null);

  /** Requested exports, newest first. */
  readonly jobs = signal<ReportExportJob[]>([]);

  /** True while an export request is being sent. */
  readonly submitting = signal(false);

  /** Id of the export being downloaded, to ignore a second click. */
  readonly downloadingJobId = signal<string | null>(null);

  /** Last error of a request or a download. */
  readonly error = signal<string | null>(null);

  /**
   * Requests an export and follows it until it ends; a second request while
   * one is being sent is ignored.
   *
   * @param request report type and, when it needs one, the course
   */
  request(request: ReportExportRequest): void {
    if (this.submitting()) {
      return;
    }
    this.error.set(null);
    this.submitting.set(true);
    this.api
      .request(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: job => {
          this.submitting.set(false);
          this.jobs.update(jobs => [job, ...jobs]);
          this.follow(job.jobId);
        },
        error: error => {
          this.submitting.set(false);
          this.error.set(this.messageOf(error));
        },
      });
  }

  /**
   * Downloads a completed export; an expired link marks the job as expired.
   *
   * @param job the export job
   */
  download(job: ReportExportJob): void {
    if (job.status !== 'COMPLETED' || this.downloadingJobId() !== null) {
      return;
    }
    this.error.set(null);
    this.downloadingJobId.set(job.jobId);
    this.api
      .download(job.jobId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob => {
          this.downloadingJobId.set(null);
          this.files.saveBlob(blob, reportExportFileName(job));
          if (this.readyJob()?.jobId === job.jobId) {
            this.readyJob.set(null);
          }
        },
        error: error => {
          this.downloadingJobId.set(null);
          if (error instanceof HttpErrorResponse && error.status === 410) {
            this.replace({ ...job, status: 'EXPIRED' });
            if (this.readyJob()?.jobId === job.jobId) {
              this.readyJob.set(null);
            }
            return;
          }
          this.error.set(this.messageOf(error));
        },
      });
  }

  /**
   * Updates the job on screen with every state the backend reports.
   *
   * @param jobId the job id
   */
  private follow(jobId: string): void {
    this.api
      .track(jobId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: job => {
          const previous = this.jobs().find(current => current.jobId === job.jobId);
          this.replace(job);
          if (previous?.status !== job.status) {
            this.announce(job);
          }
        },
        error: error => {
          const current = this.jobs().find(job => job.jobId === jobId);
          if (current) {
            this.replace({ ...current, errorMessage: this.messageOf(error) });
          }
        },
      });
  }

  /** Hides the ready notice without downloading. */
  dismissReady(): void {
    this.readyJob.set(null);
  }

  /**
   * Tells the admin that an export ended: a ready one also stays as a notice with its link.
   *
   * @param job the job that just changed state
   */
  private announce(job: ReportExportJob): void {
    const name = `${reportExportLabel(job.exportType)} (${job.courseId ?? 'toda la plataforma'})`;
    if (job.status === 'COMPLETED') {
      this.readyJob.set(job);
      this.toast.success(`Tu ${job.format} está listo`, name);
    } else if (job.status === 'FAILED') {
      this.toast.error(`No se pudo generar el ${job.format}`, job.errorMessage ?? name);
    }
  }

  private replace(updated: ReportExportJob): void {
    this.jobs.update(jobs => jobs.map(job => (job.jobId === updated.jobId ? updated : job)));
  }

  /**
   * Readable message of a failed request; a 403 means the course is out of
   * the caller's scope.
   *
   * @param error the thrown value
   * @returns the message
   */
  private messageOf(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 403) {
        return 'No tenés acceso a los reportes de ese curso.';
      }
      const body = error.error as { detail?: string; message?: string } | null;
      return body?.detail ?? body?.message ?? `La solicitud falló (${error.status}).`;
    }
    return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
  }
}
