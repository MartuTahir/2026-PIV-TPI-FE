/**
 * Audiencias para las que existe un manual de ayuda del chatbot.
 * Un manual es global: no pertenece a ninguna organización.
 */
export type HelpManualAudience = 'STUDENT' | 'PROFESSOR' | 'GESTOR' | 'ADMIN';

/** Estados posibles de un manual, tal como los devuelve el backend. */
export type HelpManualStatus = 'INDEXING' | 'ACTIVE' | 'RETIRED' | 'FAILED';

/** Datos del archivo indexado de un manual. */
export interface HelpManualFile {
  /** Nombre original del PDF, sin número de versión. */
  readonly name: string;
  /** Tamaño en bytes. */
  readonly size: number;
}

/** Un manual del catálogo global de ayuda. */
export interface HelpManual {
  readonly id: string;
  readonly audience: HelpManualAudience;
  /** Número de versión asignado por el sistema (v1, v2, ...). */
  readonly version: string;
  readonly status: HelpManualStatus;
  readonly file: HelpManualFile | null;
  /** Motivo del último fallo de indexación, cuando lo hay. */
  readonly failureReason: string | null;
}

/**
 * Forma que devuelve el backend (`HelpManualResponse`), ya en camelCase por el interceptor.
 * `version` es un entero y el archivo llega en campos planos.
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

/** Adapta la respuesta del backend al modelo de la pantalla (`v1`, archivo anidado). */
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

/** Cuerpo de `POST /help/manuals`: el archivo y la audiencia a la que pertenece. */
export interface UploadHelpManualRequest {
  readonly file: File;
  readonly audience: HelpManualAudience;
}

/** Orden de exhibición de las filas de la tabla: una por audiencia, siempre las cuatro. */
export const HELP_MANUAL_AUDIENCES: readonly HelpManualAudience[] = [
  'STUDENT',
  'PROFESSOR',
  'GESTOR',
  'ADMIN',
];

/** Tamaño máximo del PDF subido: 25 MB (igual que el backend). */
export const HELP_MANUAL_MAX_FILE_SIZE_MB = 25;
export const HELP_MANUAL_MAX_FILE_SIZE_BYTES = HELP_MANUAL_MAX_FILE_SIZE_MB * 1024 * 1024;

/** Extensión y tipo de medio aceptados para el PDF. */
export const HELP_MANUAL_ACCEPT = '.pdf';
export const HELP_MANUAL_FILE_TYPES = ['application/pdf'];

/** Formatea una cantidad de bytes para leerla en pantalla (B, KB o MB). */
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null || isNaN(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Valida en el cliente antes de enviar: tipo PDF y tamaño máximo. */
export function validateHelpManualFile(
  file: File,
): { ok: true } | { ok: false; reason: 'type' | 'size' } {
  const isPdf =
    HELP_MANUAL_FILE_TYPES.includes(file.type) || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) return { ok: false, reason: 'type' };
  if (file.size > HELP_MANUAL_MAX_FILE_SIZE_BYTES) return { ok: false, reason: 'size' };
  return { ok: true };
}
