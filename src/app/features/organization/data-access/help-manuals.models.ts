/**
 * Audiences a help-chatbot manual exists for.
 * A manual is global: it belongs to no organization.
 */
export type HelpManualAudience = 'STUDENT' | 'PROFESSOR' | 'GESTOR' | 'ADMIN';

/** Possible states of a manual, as the backend returns them. */
export type HelpManualStatus = 'INDEXING' | 'ACTIVE' | 'RETIRED' | 'FAILED';

/** Data of the indexed file of a manual. */
export interface HelpManualFile {
  /** Original PDF name, without version number. */
  readonly name: string;
  /** Size in bytes. */
  readonly size: number;
}

/** A manual of the global help catalog. */
export interface HelpManual {
  readonly id: string;
  readonly audience: HelpManualAudience;
  /** Version number assigned by the system (v1, v2, ...). */
  readonly version: string;
  readonly status: HelpManualStatus;
  readonly file: HelpManualFile | null;
  /** Reason of the last indexing failure, when there is one. */
  readonly failureReason: string | null;
}

/**
 * Shape the backend returns (`HelpManualResponse`), already in camelCase through the interceptor.
 * `version` is an integer and the file arrives in flat fields.
 */
export interface HelpManualDto {
  readonly id: string;
  readonly audience: HelpManualAudience;
  readonly version: number;
  readonly status: HelpManualStatus;
  readonly fileName: string;
  readonly fileSizeBytes: number;
  readonly failureReason?: string | null;
}

/** Adapts the backend answer to the screen model (`v1`, nested file). */
export function toHelpManual(dto: HelpManualDto): HelpManual {
  return {
    id: dto.id,
    audience: dto.audience,
    version: `v${dto.version}`,
    status: dto.status,
    file: dto.fileName ? { name: dto.fileName, size: dto.fileSizeBytes } : null,
    failureReason: dto.failureReason ?? null,
  };
}

/** Body of `POST /help/manuals`: the file and the audience it belongs to. */
export interface UploadHelpManualRequest {
  readonly file: File;
  readonly audience: HelpManualAudience;
}

/** Display order of the table rows: one per audience, always the four. */
export const HELP_MANUAL_AUDIENCES: readonly HelpManualAudience[] = [
  'STUDENT',
  'PROFESSOR',
  'GESTOR',
  'ADMIN',
];

/** Maximum size of the uploaded PDF: 25 MB (same as the backend). */
export const HELP_MANUAL_MAX_FILE_SIZE_MB = 25;
export const HELP_MANUAL_MAX_FILE_SIZE_BYTES = HELP_MANUAL_MAX_FILE_SIZE_MB * 1024 * 1024;

/** Extension and media type accepted for the PDF. */
export const HELP_MANUAL_ACCEPT = '.pdf';
export const HELP_MANUAL_FILE_TYPES = ['application/pdf'];

/** Formats a byte count for the screen (B, KB or MB). */
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null || isNaN(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Why a file is refused before it is sent. */
export type HelpManualFileRejection = 'type' | 'size' | 'empty';

/**
 * Validates on the client before sending: a `.pdf` name (the media type alone is not enough:
 * the browser guesses it), a non-empty file and the maximum size.
 */
export function validateHelpManualFile(
  file: File,
): { ok: true } | { ok: false; reason: HelpManualFileRejection } {
  if (!file.name.toLowerCase().endsWith('.pdf')) return { ok: false, reason: 'type' };
  if (file.size === 0) return { ok: false, reason: 'empty' };
  if (file.size > HELP_MANUAL_MAX_FILE_SIZE_BYTES) return { ok: false, reason: 'size' };
  return { ok: true };
}
