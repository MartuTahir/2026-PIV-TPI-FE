import { HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { merge, Observable, switchMap, takeWhile, throwError, timer } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';

import {
  isTerminalExportStatus,
  ReportExportJob,
  ReportExportRequest,
} from './report-export.models';

/** Endpoint of the asynchronous report exports (HU09). */
export const REPORT_EXPORTS_ENDPOINT = '/backoffice/reports/exports';

/** How often a running export is checked. */
export const EXPORT_POLL_INTERVAL_MS = 2_000;

/** How long a running export is followed before giving up. */
export const EXPORT_POLL_TIMEOUT_MS = 300_000;

/** Message of an export still running when the follow-up gives up. */
export const EXPORT_STILL_RUNNING_MESSAGE =
  'El export sigue en proceso. Volvé a generarlo en unos minutos.';

/**
 * Data access of the asynchronous report exports (HU09, 09-T2): requests an
 * export, follows it until it ends and downloads the CSV. The Backoffice is
 * camelCase end to end, so requests skip the case converter.
 */
@Injectable({ providedIn: 'root' })
export class ReportExportService {
  private readonly http = inject(HttpGenericService);

  /**
   * Asks the backend for an export; it answers 202 with the job PENDING.
   *
   * @param request report type and, when it needs one, the course
   * @returns the accepted job
   */
  request(request: ReportExportRequest): Observable<ReportExportJob> {
    const courseId = request.courseId?.trim();
    return this.http.post<ReportExportJob, ReportExportRequest & { format: 'CSV' }>(
      REPORT_EXPORTS_ENDPOINT,
      { exportType: request.exportType, format: 'CSV', ...(courseId ? { courseId } : {}) },
      { context: new HttpContext().set(SKIP_CASE_CONVERSION, true) },
    );
  }

  /**
   * Current state of an export job.
   *
   * @param jobId the job id
   * @returns the job
   */
  status(jobId: string): Observable<ReportExportJob> {
    return this.http.get<ReportExportJob>(this.jobUrl(jobId), {
      context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
    });
  }

  // Emits every state read and completes with the first terminal one
  // (COMPLETED, FAILED or EXPIRED). A job still running after
  // EXPORT_POLL_TIMEOUT_MS ends the follow-up with an error.
  /**
   * Follows an export job until it ends.
   *
   * @param jobId the job id
   * @returns the job states, the last one terminal
   */
  track(jobId: string): Observable<ReportExportJob> {
    const polling = timer(0, EXPORT_POLL_INTERVAL_MS).pipe(switchMap(() => this.status(jobId)));
    const deadline = timer(EXPORT_POLL_TIMEOUT_MS).pipe(
      switchMap(() => throwError(() => new Error(EXPORT_STILL_RUNNING_MESSAGE))),
    );
    return merge(polling, deadline).pipe(
      takeWhile(job => !isTerminalExportStatus(job.status), true),
    );
  }

  /**
   * Downloads the CSV of a completed export.
   *
   * @param jobId the job id
   * @returns the file content
   */
  download(jobId: string): Observable<Blob> {
    return this.http.getBlob(`${this.jobUrl(jobId)}/download`, {
      context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
    });
  }

  private jobUrl(jobId: string): string {
    return `${REPORT_EXPORTS_ENDPOINT}/${encodeURIComponent(jobId)}`;
  }
}
