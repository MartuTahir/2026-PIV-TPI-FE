import { teamName } from '../../../data-access/team-names';

/** Spanish label of the event types those teams publish; the list is open on the backend. */
const EVENT_TYPES: Record<string, string> = {
  // Tema 02 - Cursos, Cohortes, Matrícula y Profesores
  ROSTER_UPDATED: 'Listado de alumnos actualizado',
  STUDENT_ENROLLED: 'Alumno inscripto',
  STUDENT_UNENROLLED: 'Alumno dado de baja',
  STUDENT_ASSIGNED: 'Alumno asignado',
  STUDENT_REMOVED: 'Alumno removido',
  ENROLLMENT_REQUESTED: 'Inscripción solicitada',
  ENROLLMENT_ACCEPTED: 'Inscripción aceptada',
  ENROLLMENT_REJECTED: 'Inscripción rechazada',
  SURVEY_SUBMITTED: 'Encuesta respondida',
  COURSE_CREATED: 'Curso creado',
  COURSE_ACTIVATED: 'Curso activado',
  COURSE_ARCHIVED: 'Curso archivado',
  COURSE_UPDATED: 'Curso actualizado',
  COURSE_DELETED: 'Curso eliminado',
  COURSE_BASE_CREATED: 'Curso base creado',
  COURSE_BASE_UPDATED: 'Curso base actualizado',
  COURSE_MATERIAL_PUBLISHED: 'Material de curso publicado',
  COURSE_MATERIAL_RETIRED: 'Material de curso retirado',
  COURSE_MATERIAL_UPDATED: 'Material de curso actualizado',
  COURSE_MATERIAL_INGESTION_FAILED: 'Fallo de ingesta de material',
  COHORT_INVITATIONS_REQUESTED: 'Invitaciones a cohorte solicitadas',
  COHORT_INVITATIONS_SENT: 'Invitaciones a cohorte enviadas',
  COHORT_CREATED: 'Cohorte creada',
  COHORT_ACTIVATED: 'Cohorte activada',
  COHORT_ARCHIVED: 'Cohorte archivada',
  COHORT_UPDATED: 'Cohorte actualizada',
  PROFESSOR_ASSIGNED: 'Profesor asignado',
  PROFESSOR_UNASSIGNED: 'Profesor desasignado',
  PROFESSOR_REMOVED: 'Profesor removido',
  TEACHER_ASSIGNED: 'Profesor asignado',
  TEACHER_UNASSIGNED: 'Profesor desasignado',
  TEACHER_REMOVED: 'Profesor removido',

  // Tema 03 y Tema 05 - Desafíos, Intentos y Entregas
  CHALLENGE_CREATED: 'Desafío creado',
  CHALLENGE_UPDATED: 'Desafío actualizado',
  CHALLENGE_PUBLISHED: 'Desafío publicado',
  CHALLENGE_ARCHIVED: 'Desafío archivado',
  CHALLENGE_COMPLETED: 'Desafío completado',
  CHALLENGE_ABORTED: 'Desafío interrumpido',
  ATTEMPT_STARTED: 'Intento iniciado',
  ATTEMPT_SUBMITTED: 'Entrega enviada',
  ATTEMPT_EVALUATED: 'Intento evaluado',
  ATTEMPT_CLOSED: 'Intento cerrado',
  ATTEMPT_EXPIRED: 'Intento expirado',
  ATTEMPT_CANCELED: 'Intento cancelado',
  ATTEMPT_CANCELLED: 'Intento cancelado',
  ATTEMPT_ABANDONED: 'Intento abandonado',
  SUBMISSION_RECEIVED: 'Entrega recibida',
  SUBMISSION_EVALUATED: 'Entrega evaluada',

  // Tema 07 - Evaluación LLM
  SCORE_CALCULATED: 'Puntaje calculado',
  SCORE_DEFERRED: 'Puntaje postergado',
  SCORE_DEFERRED_RETRY_EXHAUSTED: 'Reintentos de puntaje agotados',
  EVALUATOR_UNAVAILABLE: 'Evaluador no disponible',
  EVALUATOR_RECOVERED: 'Evaluador recuperado',
  MESSAGE_UNBLOCKED: 'Mensaje desbloqueado',
  MODERATION_DECISION_RESOLVED: 'Moderación resuelta',
  CALIBRATION_APPROVED: 'Calibración aprobada',
  CALIBRATION_OUT_OF_TOLERANCE: 'Calibración fuera de tolerancia',
  JAILBREAK_INCIDENT_DETECTED: 'Incidente de jailbreak detectado',

  // Tema 08 - Banco y Economía
  BALANCE_CREDITED: 'Saldo acreditado',
  BALANCE_DEBITED: 'Saldo debitado',
  MOVEMENT_REVERSED: 'Movimiento revertido',
  LIFE_CREDITED: 'Vida acreditada',
  LIFE_DEBITED: 'Vida descontada',

  // Tema 10 - Roadmap
  NODE_COMPLETED: 'Nodo completado',
  NODE_UNLOCKED: 'Nodo desbloqueado',
  ROADMAP_CREATED: 'Roadmap creado',
  ROADMAP_UPDATED: 'Roadmap actualizado',

  // Tema 11 - Notificaciones
  MANUAL_STUDENT_NOTICE_REQUESTED: 'Aviso manual solicitado',
  STUDENT_NOTICE_SENT: 'Aviso a alumno enviado',
  NOTIFICATION_SENT: 'Notificación enviada',

  // Tema 12 - Administración
  GLOBAL_CONFIGURATION_CHANGED: 'Configuración global modificada',
  MODEL_CHANGED: 'Modelo de IA modificado',
  STUDENT_AT_HIGH_RISK: 'Alumno en riesgo alto',
  EXPORT_READY: 'Exportación lista',
};

/** Vocabulary for translating individual tokens when an event type is not in EVENT_TYPES. */
const VOCABULARY: Record<string, string> = {
  ABANDONED: 'abandonado',
  ABORTED: 'interrumpido',
  ACCEPTED: 'aceptada',
  ACTIVATED: 'activada',
  APPROVED: 'aprobado',
  ARCHIVED: 'archivado',
  ASSIGNED: 'asignado',
  ATTEMPT: 'intento',
  BALANCE: 'saldo',
  BASE: 'base',
  CALCULATED: 'calculado',
  CALIBRATION: 'calibración',
  CANCELED: 'cancelado',
  CANCELLED: 'cancelado',
  CHANGED: 'modificado',
  CHALLENGE: 'desafío',
  CLOSED: 'cerrado',
  COHORT: 'cohorte',
  COMPLETED: 'completado',
  CONFIGURATION: 'configuración',
  COURSE: 'curso',
  CREATED: 'creado',
  CREDITED: 'acreditado',
  DEBITED: 'debitado',
  DECISION: 'decisión',
  DEFERRED: 'postergado',
  DELETED: 'eliminado',
  DETECTED: 'detectado',
  ENROLLED: 'inscripto',
  ENROLLMENT: 'inscripción',
  EVALUATED: 'evaluado',
  EVALUATOR: 'evaluador',
  EVENT: 'evento',
  EXHAUSTED: 'agotado',
  EXPIRED: 'expirado',
  EXPORT: 'exportación',
  FAILED: 'fallido',
  GLOBAL: 'global',
  HIGH: 'alto',
  INCIDENT: 'incidente',
  INGESTION: 'ingesta',
  INVITATIONS: 'invitaciones',
  JAILBREAK: 'jailbreak',
  LIFE: 'vida',
  LIVES: 'vidas',
  MANUAL: 'manual',
  MATERIAL: 'material',
  MESSAGE: 'mensaje',
  MODEL: 'modelo',
  MODERATION: 'moderación',
  MOVEMENT: 'movimiento',
  NEW: 'nuevo',
  NODE: 'nodo',
  NOTICE: 'aviso',
  NOTIFICATION: 'notificación',
  OUT: 'fuera',
  OF: 'de',
  PROFESSOR: 'profesor',
  PUBLISHED: 'publicado',
  READY: 'listo',
  RECEIVED: 'recibido',
  RECOVERED: 'recuperado',
  REJECTED: 'rechazada',
  REMOVED: 'removido',
  REQUESTED: 'solicitado',
  RESOLVED: 'resuelto',
  RETIRED: 'retirado',
  RETRY: 'reintento',
  REVERSED: 'revertido',
  RISK: 'riesgo',
  ROADMAP: 'roadmap',
  ROSTER: 'listado',
  SCORE: 'puntaje',
  SENT: 'enviado',
  STARTED: 'iniciado',
  STUDENT: 'alumno',
  SUBMISSION: 'entrega',
  SUBMITTED: 'entregado',
  SURVEY: 'encuesta',
  TEACHER: 'profesor',
  TOLERANCE: 'tolerancia',
  UNAVAILABLE: 'no disponible',
  UNBLOCKED: 'desbloqueado',
  UNENROLLED: 'dado de baja',
  UNKNOWN: 'desconocido',
  UNLOCKED: 'desbloqueado',
  UNASSIGNED: 'desasignado',
  UPDATED: 'actualizado',
  USER: 'usuario',
};

function humanizeFallback(type: string): string {
  if (!type || typeof type !== 'string') {
    return '';
  }
  const clean = type.trim();
  const tokens = clean
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .split(/[_\\-\s]+/)
    .filter(Boolean);

  if (tokens.length === 0) {
    return clean;
  }

  const translatedWords = tokens.map(token => {
    const upper = token.toUpperCase();
    if (Object.hasOwn(VOCABULARY, upper)) {
      return VOCABULARY[upper];
    }
    return token.toLowerCase();
  });

  const fullSentence = translatedWords.join(' ');
  return fullSentence.charAt(0).toUpperCase() + fullSentence.slice(1);
}

/**
 * Readable name of a source team, from the names every admin screen shares; an unknown code is
 * shown as the backend sent it.
 */
export function sourceLabel(sourceTeam: string): string {
  return teamName(sourceTeam);
}

/**
 * Readable name of an event type in Spanish.
 * Known event types return exact canonical business labels.
 * Any unmapped event type is humanized and translated by vocabulary tokens
 * so that raw programming enums (SCREAMING_SNAKE_CASE) never leak to the UI.
 */
export function eventLabel(type: string): string {
  if (!type || typeof type !== 'string') {
    return '';
  }
  return Object.hasOwn(EVENT_TYPES, type) ? EVENT_TYPES[type] : humanizeFallback(type);
}
