import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';

import { ApiErrorResponse } from '../../../core/models';
import { ApiError } from '../../../core/models/problem-details.model';
import { HttpGenericService } from '../../../core/http';
import { CSV_TEMPLATE_ENDPOINT } from './csv-import.models';

/**
 * Extracts a user-facing message from an ApiError or HttpErrorResponse,
 * preferring the ProblemDetails detail/title or ApiErrorResponse message.
 */
function toHttpErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.problem.detail || error.problem.title || error.message;
  }
  if (error instanceof HttpErrorResponse) {
    if (typeof error.error === 'object' && error.error !== null) {
      if ('message' in error.error) {
        const message = (error.error as ApiErrorResponse).message;
        if (message) {
          return message;
        }
      }
      if ('detail' in error.error) {
        const detail = (error.error as { detail?: string }).detail;
        if (detail) {
          return detail;
        }
      }
    }
    return `${error.status} ${error.statusText}`.trim();
  }
  return error instanceof Error ? error.message : 'Falló la solicitud.';
}

/**
 * Data-access service for the CSV roster template download.
 *
 * Uploading the completed file is a roster mutation and lives in
 * {@link RosterUploadService}, so both upload channels (manual and CSV) share
 * one service and one response normalization.
 */
@Injectable({ providedIn: 'root' })
export class CsvImportService {
  private readonly httpService = inject(HttpGenericService);

  /** Downloads the CSV roster template as a Blob for the given cohort. */
  downloadTemplate(cohortId: string): Observable<Blob> {
    if (!cohortId) {
      return throwError(() => new Error('Falta el identificador de la cohorte.'));
    }
    const endpoint = CSV_TEMPLATE_ENDPOINT.replace('{cohortId}', encodeURIComponent(cohortId));
    return this.httpService
      .getBlob(endpoint)
      .pipe(catchError(error => throwError(() => new Error(toHttpErrorMessage(error)))));
  }
}
