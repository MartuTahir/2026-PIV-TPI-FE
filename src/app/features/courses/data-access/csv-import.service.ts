import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';

import { ApiErrorResponse } from '../../../core/models';
import { HttpGenericService } from '../../../core/http';
import { CsvImportResult, CSV_IMPORT_ENDPOINT, CSV_TEMPLATE_ENDPOINT } from './csv-import.models';

/** Import result reported when the backend answers with an empty body (e.g. 204). */
const EMPTY_IMPORT_RESULT: CsvImportResult = {
  processedCount: 0,
  addedCount: 0,
  duplicatesCount: 0,
  rejectedCount: 0,
  errors: [],
};

/**
 * Extracts a user-facing message from an HttpErrorResponse, preferring the
 * standard ApiErrorResponse message and falling back to the HTTP status.
 */
function toHttpErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (typeof error.error === 'object' && error.error !== null && 'message' in error.error) {
      const message = (error.error as ApiErrorResponse).message;
      if (message) {
        return message;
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

  /** Downloads the CSV roster template as a Blob. */
  downloadTemplate(): Observable<Blob> {
    return this.httpService
      .getBlob(CSV_TEMPLATE_ENDPOINT)
      .pipe(catchError(error => throwError(() => new Error(toHttpErrorMessage(error)))));
  }

  /** Sends the completed CSV roster file to be imported by the backend. */
  importRoster(file: File): Observable<CsvImportResult> {
    const formData = new FormData();
    formData.append('file', file, file.name);

    return this.httpService.post<CsvImportResult>(CSV_IMPORT_ENDPOINT, formData).pipe(
      map(result => result ?? EMPTY_IMPORT_RESULT),
      catchError(error => throwError(() => new Error(toHttpErrorMessage(error)))),
    );
  }
}
