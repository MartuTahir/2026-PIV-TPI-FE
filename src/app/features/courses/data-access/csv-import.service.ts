import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';

import { ApiErrorResponse } from '../../../core/models';
import { ApiError } from '../../../core/models/problem-details.model';
import { HttpGenericService } from '../../../core/http';
import {
  ADD_ROSTER_ENTRY_ENDPOINT,
  AddRosterEntryRequest,
  CsvImportResult,
  CSV_IMPORT_ENDPOINT,
  CSV_TEMPLATE_ENDPOINT,
  RawStudentRosterUploadSummaryDto,
} from './csv-import.models';

/** Import result reported when the backend answers with an empty body (e.g. 204). */
const EMPTY_IMPORT_RESULT: CsvImportResult = {
  processedCount: 0,
  addedCount: 0,
  duplicatesCount: 0,
  rejectedCount: 0,
  errors: [],
};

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
  return error instanceof Error ? error.message : 'Request failed.';
}

/**
 * Data-access service for the CSV roster template workflow.
 *
 * Multipart uploads and Blob downloads use the shared HttpGenericService:
 * the inbox interceptor skips binary payloads and the snake_case import
 * result is converted to camelCase automatically.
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

  /** Sends the completed CSV roster file to be imported for the given cohort. */
  importRoster(cohortId: string, file: File): Observable<CsvImportResult> {
    if (!cohortId) {
      return throwError(() => new Error('Falta el identificador de la cohorte.'));
    }
    const endpoint = CSV_IMPORT_ENDPOINT.replace('{cohortId}', encodeURIComponent(cohortId));
    const formData = new FormData();
    formData.append('file', file, file.name);

    return this.httpService.post<RawStudentRosterUploadSummaryDto>(endpoint, formData).pipe(
      map(raw => {
        if (!raw) {
          return EMPTY_IMPORT_RESULT;
        }
        return {
          processedCount: raw.processedCount ?? 0,
          addedCount: raw.addedCount ?? 0,
          duplicatesCount: raw.duplicateCount ?? raw.duplicatesCount ?? 0,
          rejectedCount: raw.rejectedCount ?? 0,
          errors: (raw.errors ?? []).map(err => ({
            row: err.rowNumber ?? err.row ?? 0,
            rowNumber: err.rowNumber,
            field: err.field,
            message: err.message,
          })),
        };
      }),
      catchError(error => throwError(() => new Error(toHttpErrorMessage(error)))),
    );
  }

  /**
   * Adds one email to the cohort roster, with the same permissions as the CSV
   * upload. When the cohort is already ACTIVE, its invitation goes out at once.
   */
  addRosterEntry(cohortId: string, institutionalEmail: string): Observable<void> {
    if (!cohortId) {
      return throwError(() => new Error('Falta el identificador de la cohorte.'));
    }
    const endpoint = ADD_ROSTER_ENTRY_ENDPOINT.replace('{cohortId}', encodeURIComponent(cohortId));
    const body: AddRosterEntryRequest = { institutionalEmail };
    return this.httpService.post<void, AddRosterEntryRequest>(endpoint, body);
  }
}
