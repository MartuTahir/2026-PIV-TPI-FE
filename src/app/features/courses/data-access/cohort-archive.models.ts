import { HttpErrorResponse } from '@angular/common/http';

/** Reason returned in the `code` field when a cohort cannot be archived (409). */
export type CohortArchiveConflictCode =
  | 'COHORT_NOT_ACTIVE'
  | 'PENDING_ENROLLMENTS'
  | 'MISSING_FINAL_ACADEMIC_STATUS'
  | 'PENDING_BLOCKING_QUIZZES'
  | 'OPEN_CHALLENGE_ATTEMPTS';

const CONFLICT_MESSAGES: Readonly<Record<CohortArchiveConflictCode, string>> = {
  COHORT_NOT_ACTIVE: 'Solo se puede archivar una cohorte que esté activa.',
  PENDING_ENROLLMENTS:
    'Hay solicitudes de matrícula pendientes. Aprobalas o rechazalas antes de archivar.',
  MISSING_FINAL_ACADEMIC_STATUS:
    'Hay alumnos sin situación académica final. Cargala para todos antes de archivar.',
  PENDING_BLOCKING_QUIZZES:
    'Hay alumnos que todavía no entregaron un cuestionario marcado como bloqueante.',
  OPEN_CHALLENGE_ATTEMPTS:
    'Hay desafíos con intentos abiertos o sin calificar en el Motor de Desafíos.',
};

function isConflictCode(value: unknown): value is CohortArchiveConflictCode {
  return typeof value === 'string' && value in CONFLICT_MESSAGES;
}

/** Maps a failed archive request to a message the user can act on. */
export function archiveErrorMessage(error: HttpErrorResponse): string {
  const body: unknown = error.error;
  const code = typeof body === 'object' && body !== null && 'code' in body ? body.code : null;

  if (error.status === 409 && isConflictCode(code)) {
    return CONFLICT_MESSAGES[code];
  }
  switch (error.status) {
    case 403:
      return 'No tenés permiso para archivar esta cohorte.';
    case 404:
      return 'La cohorte no existe o fue dada de baja.';
    case 409:
      return 'La cohorte todavía no cumple los requisitos para archivarse.';
    case 503:
      return 'El Motor de Desafíos no está disponible y no se puede confirmar que no haya desafíos abiertos. Intentá más tarde.';
    default:
      return 'No se pudo archivar la cohorte. Intentá nuevamente en unos minutos.';
  }
}

/** Formats a date as `YYYY-MM-DD` in the local time zone, the format of `endDate`. */
export function toLocalIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** True while the course is still running: the end date has not passed yet. */
export function endsAfter(endDate: string | undefined, today: string): boolean {
  return !!endDate && endDate >= today;
}
