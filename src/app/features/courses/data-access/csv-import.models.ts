/**
 * Result returned by the CSV roster import endpoint (BE-3 dependency).
 * The data-access service normalizes backend snake_case keys to camelCase.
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
  message: string;
}

/** Endpoint that streams the CSV roster template (BE-1 dependency). */
export const CSV_TEMPLATE_ENDPOINT = '/v1/cohorts/template';

/** Endpoint that ingests the completed CSV roster file. */
export const CSV_IMPORT_ENDPOINT = '/v1/cohorts/import';

/** Accepted file extension for the roster template. */
export const CSV_FILE_EXTENSION = '.csv';

/** `accept` value for the roster picker: only CSV files can be selected. */
export const CSV_MIME_TYPES = '.csv,text/csv';

/** Maximum upload size for the CSV file (5 MB). */
export const CSV_MAX_SIZE_BYTES = 5 * 1024 * 1024;

/** Fallback file name used when the browser download is triggered. */
export const CSV_TEMPLATE_FILE_NAME = 'plantilla-padron.csv';
