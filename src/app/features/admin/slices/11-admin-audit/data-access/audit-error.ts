import { redactTechnicalIds } from '../../../utils/redact-technical-ids.util';
import { toErrorApi } from '../../08-resilience-error-api';

/** The backend message a screen may add under its own text: readable, and without technical ids. */
function safeDetail(message: string): string | null {
  return redactTechnicalIds(message) || null;
}

/** What the audit screen shows for a failed query. */
export interface AuditErrorView {
  /** Main message, in Spanish, for the ADMIN. */
  message: string;
  /** Backend message (`ErrorApi.message`) when it adds useful detail. */
  detail: string | null;
  /** Whether retrying the same query can succeed. */
  retryable: boolean;
}

/**
 * Maps a failed `GET /backoffice/audit` to a message for the ADMIN.
 *
 * The Backoffice answers `ErrorApi`: 400 for an invalid filter, 401 without a
 * valid session and 403 without the ADMIN role. It serves the history itself,
 * so a 502 or 503 comes from the Gateway when the Backoffice cannot answer.
 * A 401 is not redirected here: the session flow of the app owns that.
 */
export function describeAuditError(error: unknown): AuditErrorView {
  const errorApi = toErrorApi(error);
  switch (errorApi.status) {
    case 400:
      return {
        message: 'Revisá los filtros de la búsqueda.',
        detail: safeDetail(errorApi.message),
        retryable: false,
      };
    case 401:
      return {
        message: 'Tu sesión no es válida. Volvé a iniciar sesión.',
        detail: null,
        retryable: false,
      };
    case 403:
      return {
        message: 'No tenés permisos para ver la auditoría administrativa.',
        detail: null,
        retryable: false,
      };
    case 404:
      return {
        message: 'La auditoría no está disponible en este contexto.',
        detail: null,
        retryable: false,
      };
    case 0:
    case 503:
      return {
        message: 'El Backoffice no está disponible. Reintentá en unos minutos.',
        detail: null,
        retryable: true,
      };
    case 502:
      return {
        message: 'El Backoffice no pudo devolver el historial de auditoría.',
        detail: safeDetail(errorApi.message),
        retryable: true,
      };
    default:
      return {
        message: 'No se pudo cargar la auditoría administrativa.',
        detail: safeDetail(errorApi.message),
        retryable: true,
      };
  }
}
