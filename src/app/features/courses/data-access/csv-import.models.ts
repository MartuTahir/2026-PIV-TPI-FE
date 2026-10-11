/**
 * Result returned by the CSV roster import endpoint.
 * The data-access service normalizes backend keys to camelCase.
 */
export interface CsvImportResult {
  /** Total number of rows scanned while processing the template. */
  processedCount: number;
  /** Number of rows that were accepted and added as students. */
  addedCount: number;
  /** Number of rows discarded because they duplicated an existing record. */
  duplicatesCount: number;
  /** Number of rows rejected because they were invalid. */
  rejectedCount: number;
  /** Row-level errors reported by the backend while processing the CSV file. */
  errors: CsvImportRowError[];
}

/** Row-level error reported by the backend while processing the CSV file. */
export interface CsvImportRowError {
  row: number;
  rowNumber?: number;
  field?: string;
  message: string;
}

/** Wire DTO returned by POST /course/course-cohorts/{cohortId}/student-template */
export interface RawStudentRosterUploadSummaryDto {
  processedCount?: number;
  addedCount?: number;
  duplicateCount?: number;
  duplicatesCount?: number;
  rejectedCount?: number;
  errors?: {
    rowNumber?: number;
    row?: number;
    field?: string;
    message: string;
  }[];
}

/** Endpoint that ingests the completed CSV roster file. */
export const CSV_IMPORT_ENDPOINT = '/course/course-cohorts/{cohortId}/student-template';

/** Endpoint that adds a single email to the roster. */
export const ADD_ROSTER_ENTRY_ENDPOINT = '/course/course-cohorts/{cohortId}/student-roster/entries';

/** Body of the single-email addition; the interceptor sends `institutional_email`. */
export interface AddRosterEntryRequest {
  institutionalEmail: string;
}

/** Header of the one-column template the app offers; the backend also reads a header-only file. */
export const CSV_TEMPLATE_HEADER = 'institutional_email';

/**
 * Builds the roster template offered for download: a single header row.
 * The backend parser accepts it as-is and still reads the legacy four-column
 * template, so a previously downloaded file keeps working.
 */
export function buildRosterTemplateCsv(): Blob {
  return new Blob([`${CSV_TEMPLATE_HEADER}\n`], { type: 'text/csv;charset=utf-8' });
}

/** Accepted file extension for the roster template. */
export const CSV_FILE_EXTENSION = '.csv';

/** `accept` value for the roster picker: only CSV files can be selected. */
export const CSV_MIME_TYPES = '.csv,text/csv';

/** Maximum upload size for the CSV file (5 MB). */
export const CSV_MAX_SIZE_BYTES = 5 * 1024 * 1024;

/** Fallback file name used when the browser download is triggered. */
export const CSV_TEMPLATE_FILE_NAME = 'plantilla-padron.csv';
