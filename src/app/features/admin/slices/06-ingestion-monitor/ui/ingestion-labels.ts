/** Spanish name of the teams (source codes) the backoffice ingests events from. */
const SOURCE_TEAMS: Record<string, string> = {
  T02: 'Cursos',
  T03: 'Desafíos',
  T05: 'Prácticos',
  T07: 'Evaluación con IA',
  T08: 'Banco',
  T10: 'Roadmap',
};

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

/** Readable name of a source team; an unknown code is shown as the backend sent it. */
export function sourceLabel(sourceTeam: string): string {
  return SOURCE_TEAMS[sourceTeam] ?? sourceTeam;
}

/** Readable name of an event type; an unknown one drops the SCREAMING_SNAKE ("NEW_TYPE" → "New type"). */
export function eventLabel(type: string): string {
  const words = type.replaceAll('_', ' ').trim().toLowerCase();
  return EVENT_TYPES[type] ?? words.charAt(0).toUpperCase() + words.slice(1);
}
