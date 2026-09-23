import { Injectable } from '@angular/core';
import { Observable, from } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { CsvImportResult, CSV_IMPORT_ENDPOINT, CSV_TEMPLATE_ENDPOINT } from './csv-import.models';

/**
 * Extracts a user-facing message from a failed fetch response,
 * falling back to the HTTP status when the body has no message.
 */
async function toErrorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (
      typeof body === 'object' &&
      body !== null &&
      'message' in body &&
      typeof (body as { message?: unknown }).message === 'string'
    ) {
      return (body as { message: string }).message;
    }
  } catch {
    // Non-JSON error bodies are handled by the status fallback below.
  }
  return `${response.status} ${response.statusText}`;
}

/**
 * Maps the backends snake_case import result to the camelCase model expected
 * by the UI. The case-converter interceptor only applies to HttpClient calls,
 * so raw fetch responses are normalized here.
 */
function toImportResult(body: unknown): CsvImportResult {
  const record = (body ?? {}) as Record<string, unknown>;
  return {
    processedCount: Number(record['processedCount'] ?? record['processed_count'] ?? 0),
    addedCount: Number(record['addedCount'] ?? record['added_count'] ?? 0),
    duplicatesCount: Number(record['duplicatesCount'] ?? record['duplicates_count'] ?? 0),
    rejectedCount: Number(record['rejectedCount'] ?? record['rejected_count'] ?? 0),
    errors: Array.isArray(record['errors']) ? (record['errors'] as CsvImportResult['errors']) : [],
  };
}

/**
 * Data-access service for the CSV roster template workflow.
 *
 * Uses the native `fetch` API instead of the shared HttpClient on purpose:
 * the global `caseConverterInterceptor` would flatten `FormData` and `Blob`
 * bodies into empty objects, so binary uploads/downloads must bypass it.
 * Base URL resolution still uses `environment.apiUrl` (`/api`).
 *
 * TODO: Replace these endpoints with the real Tema 02 contracts once
 * the backend exposes the template download (BE-1) and the import command.
 */
@Injectable({ providedIn: 'root' })
export class CsvImportService {
  private readonly baseUrl = environment.apiUrl;

  /** Downloads the CSV roster template as a Blob. */
  downloadTemplate(): Observable<Blob> {
    return from(
      fetch(`${this.baseUrl}${CSV_TEMPLATE_ENDPOINT}`, { credentials: 'same-origin' }).then(
        async response => {
          if (!response.ok) {
            return Promise.reject(new Error(await toErrorMessage(response)));
          }
          return response.blob();
        },
      ),
    );
  }

  /** Sends the completed CSV roster file to be imported by the backend. */
  importRoster(file: File): Observable<CsvImportResult> {
    const formData = new FormData();
    formData.append('file', file, file.name);

    return from(
      fetch(`${this.baseUrl}${CSV_IMPORT_ENDPOINT}`, {
        method: 'POST',
        body: formData,
        credentials: 'same-origin',
      }).then(async response => {
        if (!response.ok) {
          return Promise.reject(new Error(await toErrorMessage(response)));
        }
        const body: unknown = response.status === 204 ? {} : await response.json();
        return toImportResult(body);
      }),
    );
  }
}
