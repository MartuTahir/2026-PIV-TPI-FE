import { backofficeErrorStatus } from '../../08-resilience-error-api';

/** What the audit screen shows for a failed query. */
export interface AuditErrorView {
  /** What happened and what to do, in Spanish, for the ADMIN. */
  message: string;
  /** Whether retrying the same query can succeed. */
  retryable: boolean;
}

/**
 * Maps a failed `GET /backoffice/audit` to a message for the ADMIN.
 *
 * The Backoffice answers 400 for an invalid filter, 401 without a valid session and 403 without
 * the ADMIN role. It serves the history itself, so a 502 or 503 comes from the Gateway when the
 * Backoffice cannot answer. A 401 is not redirected here: the session flow of the app owns that.
 *
 * Only the status is read. The text of the answer is never shown: the Backoffice writes it in
 * English for its logs, and it may name internal fields or services.
 */
export function describeAuditError(error: unknown): AuditErrorView {
  switch (backofficeErrorStatus(error)) {
    case 400:
      return {
        message:
          'Algún filtro de la búsqueda no es válido. Revisá las fechas y los demás filtros, y volvé a buscar.',
        retryable: false,
      };
    case 401:
      return {
        message: 'Tu sesión no es válida. Volvé a iniciar sesión.',
        retryable: false,
      };
    case 403:
      return {
        message: 'No tenés permisos para ver la auditoría administrativa.',
        retryable: false,
      };
    case 404:
      return {
        message: 'La auditoría no está disponible en este contexto.',
        retryable: false,
      };
    case 0:
      return {
        message:
          'No pudimos conectarnos con el Backoffice. Revisá tu conexión a internet y reintentá.',
        retryable: true,
      };
    case 503:
      return {
        message: 'El Backoffice no está disponible. Reintentá en unos minutos.',
        retryable: true,
      };
    case 502:
      return {
        message:
          'El Backoffice no pudo devolver el historial de auditoría a tiempo. Reintentá en unos instantes.',
        retryable: true,
      };
    default:
      return {
        message:
          'No se pudo cargar la auditoría administrativa. Reintentá en unos instantes; si sigue pasando, avisá al equipo de Backoffice.',
        retryable: true,
      };
  }
}
