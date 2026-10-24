/**
 * HU108: importing questions into the bank of a course from a file.
 *
 * The backend (`POST /items/imports?cohortId=`) imports row by row: a row with an error is
 * reported with its row, column and rule, and the other rows are still imported. A question
 * that was already imported is reported as existing instead of created again. Only what stops
 * the whole file from being read answers 400 (`file: item_import.<rule>; ...`).
 */

/** Extensions the import accepts today. XLSX joins when its backend reader lands (#8208). */
export const QUESTION_IMPORT_EXTENSIONS: readonly string[] = ['.csv'];

/** `accept` of the file picker: the extensions plus the MIME type browsers report for CSV. */
export const QUESTION_IMPORT_ACCEPT = '.csv,text/csv';

/**
 * Largest file the backend takes (`app.import.max-bytes`, 1 MiB). Checked before sending so
 * the professor gets the reason at once instead of the 413 of the edge nginx (2 MiB).
 */
export const QUESTION_IMPORT_MAX_BYTES = 1024 * 1024;

/** Most questions per file (`app.import.max-questions`), shown in the hint. */
export const QUESTION_IMPORT_MAX_QUESTIONS = 200;

/**
 * Template with one example per supported type, served from the front assets until the
 * backend serves it (`GET /items/imports/template`, #8206). It carries a UTF-8 BOM so Excel
 * opens it with the accents right.
 */
export const QUESTION_IMPORT_TEMPLATE_URL = 'assets/templates/question-import-template.csv';

/** Name the template is saved with. */
export const QUESTION_IMPORT_TEMPLATE_NAME = 'plantilla-importacion-preguntas.csv';

/** The `field` the backend uses for a rejection that is not tied to one column. */
export const WHOLE_ROW_FIELD = 'row';

/** A row that ended in a question of the bank: created, or the one that was already there. */
export interface ImportedQuestionRow {
  /** Row in the professor's spreadsheet, counting the header as 1. */
  rowNumber: number;
  /** The question of the bank. */
  itemId: number;
}

/** A problem of one row. */
export interface QuestionImportRowError {
  /** Row in the professor's spreadsheet, counting the header as 1. */
  rowNumber: number;
  /** Column of the file (`correct_option`), or {@link WHOLE_ROW_FIELD}. */
  field: string;
  /** Shared error code (`VALIDATION_REQUIRED`). */
  code: string;
  /** Dotted rule (`item.criterion.multiple_choice.correct_index_required`), the i18n key. */
  rule: string;
}

/** What happened with every row of an imported file. */
export interface QuestionImportResult {
  /** Rows read, blank rows excluded. */
  processedCount: number;
  /** Rows that created a question. */
  addedCount: number;
  /** Rows whose question was already in the bank. */
  duplicateCount: number;
  /** Rows not imported; a row with two problems counts once. */
  rejectedCount: number;
  /** The rows that created a question. */
  added: ImportedQuestionRow[];
  /** The rows whose question was already in the bank, with that question. */
  duplicates: ImportedQuestionRow[];
  /** One entry per problem of a rejected row. */
  errors: QuestionImportRowError[];
}

/**
 * The response after the case-converter interceptor (`ItemFileImportResponse`): camelCase, and
 * every field optional so a truncated body still normalizes to zero counts.
 */
export interface RawQuestionImportResult {
  processedCount?: number;
  addedCount?: number;
  duplicateCount?: number;
  rejectedCount?: number;
  added?: { rowNumber?: number; itemId?: number }[];
  duplicates?: { rowNumber?: number; itemId?: number }[];
  errors?: { rowNumber?: number; field?: string; code?: string; params?: { rule?: unknown } }[];
}

const rowsOf = (rows: RawQuestionImportResult['added']): ImportedQuestionRow[] =>
  (rows ?? [])
    .filter(
      (row): row is ImportedQuestionRow =>
        typeof row.rowNumber === 'number' && typeof row.itemId === 'number',
    )
    .map(row => ({ rowNumber: row.rowNumber, itemId: row.itemId }));

/**
 * Normalizes the import response.
 * @param raw the body as the interceptor leaves it
 * @returns the result with every list present and the counts at zero when missing
 */
export function normalizeImportResult(raw: RawQuestionImportResult | null): QuestionImportResult {
  const body = raw ?? {};
  return {
    processedCount: body.processedCount ?? 0,
    addedCount: body.addedCount ?? 0,
    duplicateCount: body.duplicateCount ?? 0,
    rejectedCount: body.rejectedCount ?? 0,
    added: rowsOf(body.added),
    duplicates: rowsOf(body.duplicates),
    errors: (body.errors ?? []).map(error => ({
      rowNumber: error.rowNumber ?? 0,
      field: error.field ?? WHOLE_ROW_FIELD,
      code: error.code ?? '',
      rule: typeof error.params?.rule === 'string' ? error.params.rule : '',
    })),
  };
}

/** Why a picked file is not sent. */
export type ImportFileProblem = 'empty' | 'extension' | 'size';

/**
 * Checks a picked file before sending it. A file picked from the dialog already passed the
 * `accept`, but the name is checked again because the dialog lets "All files" through.
 * @param file the picked file
 * @returns the problem, or undefined when it can be sent
 */
export function importFileProblem(file: File): ImportFileProblem | undefined {
  const name = file.name.trim().toLowerCase();
  if (!QUESTION_IMPORT_EXTENSIONS.some(extension => name.endsWith(extension))) {
    return 'extension';
  }
  if (file.size === 0) {
    return 'empty';
  }
  return file.size > QUESTION_IMPORT_MAX_BYTES ? 'size' : undefined;
}
