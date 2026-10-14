import { teamName } from '../../../data-access/team-names';

/** Spanish label of the event types those teams publish; the list is open on the backend. */
const EVENT_TYPES: Record<string, string> = {
  ROSTER_UPDATED: 'Listado de alumnos actualizado',
  STUDENT_ENROLLED: 'Alumno inscripto',
  STUDENT_UNENROLLED: 'Alumno dado de baja',
  SURVEY_SUBMITTED: 'Encuesta respondida',
  CHALLENGE_COMPLETED: 'Desafío completado',
  CHALLENGE_ABORTED: 'Desafío interrumpido',
  SCORE_CALCULATED: 'Puntaje calculado',
  SCORE_DEFERRED: 'Puntaje postergado',
  BALANCE_CREDITED: 'Saldo acreditado',
  BALANCE_DEBITED: 'Saldo debitado',
  MOVEMENT_REVERSED: 'Movimiento revertido',
  LIFE_CREDITED: 'Vida acreditada',
  LIFE_DEBITED: 'Vida descontada',
  NODE_COMPLETED: 'Nodo completado',
  NODE_UNLOCKED: 'Nodo desbloqueado',
};

/**
 * Readable name of a source team, from the names every admin screen shares; an unknown code is
 * shown as the backend sent it.
 */
export function sourceLabel(sourceTeam: string): string {
  return teamName(sourceTeam);
}

/** Readable name of an event type; an unknown one stays as sent, so a missing mapping is visible. */
export function eventLabel(type: string): string {
  return Object.hasOwn(EVENT_TYPES, type) ? EVENT_TYPES[type] : type;
}
