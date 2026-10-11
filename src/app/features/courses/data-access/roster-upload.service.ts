import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, throwError } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { ApiError } from '../../../core/models/problem-details.model';

import { CsvImportResult, RawStudentRosterUploadSummaryDto } from './csv-import.models';
import {
  MANUAL_DUPLICATE_MESSAGE,
  MANUAL_ENROLLMENT_ENDPOINT,
  ManualEnrollmentRequest,
  ManualEnrollmentResult,
  RawStudentRosterEntryDto,
} from './roster-upload.models';

/**
 * Turn a transport failure into a message the professor can act on.
 *
 * The DoD asks for 403/400/500 to be handled apart, because they mean different
 * things here: 403 is a permission problem the user cannot fix by retrying, 400
 * is a rejected address worth correcting, and 5xx is a backend hiccup that is
 * worth retrying. A single generic message would hide all three.
 */
function toRosterUploadErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.problem.detail || error.problem.title || fallback;
  }
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;
    if (typeof body === 'object' && body !== null) {
      if ('detail' in body && typeof body.detail === 'string' && body.detail) return body.detail;
      if ('message' in body && typeof body.message === 'string' && body.message) {
        return body.message;
      }
    }
    if (error.status === 403) {
      return 'No tenés permisos para modificar el padrón de esta cohorte.';
    }
    if (error.status === 400) {
      return 'El backend rechazó el envío. Revisá los datos e intentá nuevamente.';
    }
    if (error.status >= 500) {
      return 'El servicio de padrón no está disponible. Intentá en unos minutos.';
    }
    return `${error.status} ${error.statusText}`.trim() || fallback;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

/** Message carried by the backend error body, when it has one. */
function backendMessageOf(error: unknown): string | undefined {
  if (error instanceof ApiError) {
    return error.problem.detail || error.problem.title;
  }
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;
    if (typeof body === 'object' && body !== null) {
      if ('detail' in body && typeof body.detail === 'string' && body.detail) {
        return body.detail;
      }
      if ('message' in body && typeof body.message === 'string' && body.message) {
        return body.message;
      }
    }
  }
  return undefined;
}

/**
 * Whether the backend refused the request because the email was already listed.
 *
 * The manual alta answers 201 on success and 400 on a duplicate, so the plain
 * HTTP status cannot tell a duplicate from a malformed address; the specific
 * message is what distinguishes the two.
 */
function isDuplicateError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return (
      error.problem.status === 400 &&
      (error.problem.detail === MANUAL_DUPLICATE_MESSAGE ||
        error.problem.title === MANUAL_DUPLICATE_MESSAGE)
    );
  }
  return (
    error instanceof HttpErrorResponse &&
    error.status === 400 &&
    backendMessageOf(error) === MANUAL_DUPLICATE_MESSAGE
  );
}

/**
 * Builds the standard metrics for a single manual alta.
 *
 * The `student-roster/entries` endpoint answers with the stored entry rather
 * than a summary, so the counters are derived: one email was read and stored.
 */
function addedResult(): ManualEnrollmentResult {
  return {
    processedCount: 1,
    addedCount: 1,
    duplicateCount: 0,
    rejectedCount: 0,
    errors: [],
  };
}

/** Metrics for a duplicate: the email was read but nothing was written. */
function duplicateResult(): ManualEnrollmentResult {
  return {
    processedCount: 1,
    addedCount: 0,
    duplicateCount: 1,
    rejectedCount: 0,
    errors: [],
  };
}

/**
 * Data-access service for both roster upload channels.
 *
 * Manual and CSV enrollment differ only in the payload (JSON body vs multipart),
 * so both live here and the shared modal stays free of transport concerns.
 */
@Injectable({ providedIn: 'root' })
export class RosterUploadService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Enrolls a single student by institutional email.
   *
   * The backend stores the entry and answers with it, so a success maps to
   * `addedCount: 1`. A duplicate answers 400 with the same message a duplicate
   * CSV row reports: it is normalized into a `duplicateCount` result so the
   * modal renders its "already listed" callout instead of an error.
   */
  enrollManually(
    cohortId: string,
    payload: ManualEnrollmentRequest,
  ): Observable<ManualEnrollmentResult> {
    if (!cohortId) {
      return throwError(() => new Error('Falta el identificador de la cohorte.'));
    }
    const endpoint = MANUAL_ENROLLMENT_ENDPOINT.replace('{cohortId}', encodeURIComponent(cohortId));
    return this.httpService
      .post<RawStudentRosterEntryDto, ManualEnrollmentRequest>(endpoint, payload)
      .pipe(
        map(() => addedResult()),
        catchError(error => {
          if (isDuplicateError(error)) {
            return of(duplicateResult());
          }
          return throwError(
            () => new Error(toRosterUploadErrorMessage(error, 'No se pudo agregar el alumno.')),
          );
        }),
      );
  }

  /** Imports a completed CSV roster file for the cohort. */
  importCsv(cohortId: string, file: File): Observable<CsvImportResult> {
    if (!cohortId) {
      return throwError(() => new Error('Falta el identificador de la cohorte.'));
    }
    const formData = new FormData();
    formData.append('file', file, file.name);
    return this.httpService
      .post<RawStudentRosterUploadSummaryDto>(
        `/course/course-cohorts/${encodeURIComponent(cohortId)}/student-template`,
        formData,
      )
      .pipe(
        map(raw => {
          if (!raw) {
            return {
              processedCount: 0,
              addedCount: 0,
              duplicateCount: 0,
              duplicatesCount: 0,
              rejectedCount: 0,
              errors: [],
            };
          }
          return {
            processedCount: raw.processedCount ?? 0,
            addedCount: raw.addedCount ?? 0,
            duplicateCount: raw.duplicateCount ?? raw.duplicatesCount ?? 0,
            ...(raw.duplicatesCount !== undefined ? { duplicatesCount: raw.duplicatesCount } : {}),
            rejectedCount: raw.rejectedCount ?? 0,
            errors: (raw.errors ?? []).map(err => ({
              row: err.rowNumber ?? err.row ?? 0,
              ...(err.rowNumber !== undefined ? { rowNumber: err.rowNumber } : {}),
              field: err.field,
              message: err.message,
            })),
          };
        }),
        catchError(error =>
          throwError(
            () =>
              new Error(toRosterUploadErrorMessage(error, 'No se pudo procesar el archivo CSV.')),
          ),
        ),
      );
  }
}
