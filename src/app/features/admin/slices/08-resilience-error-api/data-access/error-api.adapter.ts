import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../../../../../core/models/problem-details.model';
import { ErrorApi } from './error-api.model';

/**
 * Fallback shown when the server gives no usable message. `HttpErrorResponse.message` is never used:
 * Angular fills it with internal diagnostics that include the request URL
 * ("Http failure response for ..." / "Http failure during parsing for ...").
 */
const DEFAULT_SERVER_MESSAGE = 'Ocurrió un error inesperado del servidor.';

/**
 * Checks whether a body is an HTML page (e.g. a proxy or gateway error page) rather than a message.
 * Relies on the response `Content-Type` when available, otherwise only on a document prefix, so plain
 * text that merely mentions tags such as `<p>` or `<div>` is kept as a message.
 */
function isHtmlContent(value: string, contentType?: string | null): boolean {
  if (contentType?.toLowerCase().includes('text/html')) {
    return true;
  }
  const trimmed = value.trim().toLowerCase();
  return trimmed.startsWith('<!doctype html') || trimmed.startsWith('<html');
}

/**
 * Type guard to determine if an unknown value satisfies the `ErrorApi` structure.
 */
export function isErrorApi(value: unknown): value is ErrorApi {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate['timestamp'] === 'string' &&
    typeof candidate['status'] === 'number' &&
    Number.isFinite(candidate['status']) &&
    typeof candidate['error'] === 'string' &&
    typeof candidate['message'] === 'string'
  );
}

/**
 * Adapts an unknown error into a normalized `ErrorApi` object.
 * Handles `HttpErrorResponse` (JSON, string, HTML, network status 0), standard `Error` objects,
 * strings, and unexpected shapes.
 */
export function toErrorApi(error: unknown): ErrorApi {
  const currentTimestamp = new Date().toISOString();

  if (isErrorApi(error)) {
    return error;
  }

  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return {
        timestamp: currentTimestamp,
        status: 0,
        error: 'Error de red',
        message:
          'No pudimos conectarnos con el servidor de administración. Verificá tu conexión de red o intentá de nuevo más tarde.',
      };
    }

    if (isErrorApi(error.error)) {
      return {
        timestamp: error.error.timestamp || currentTimestamp,
        status: error.error.status,
        error: error.error.error,
        message: error.error.message,
      };
    }

    if (typeof error.error === 'string') {
      const isHtml = isHtmlContent(error.error, error.headers?.get('Content-Type'));
      return {
        timestamp: currentTimestamp,
        status: error.status || 500,
        error: error.statusText || 'Error del servidor',
        message: isHtml
          ? `Unexpected HTML response received from administration service (HTTP ${error.status || 500}).`
          : error.error.trim() || DEFAULT_SERVER_MESSAGE,
      };
    }

    if (typeof error.error === 'object' && error.error !== null) {
      const record = error.error as Record<string, unknown>;
      const status = typeof record['status'] === 'number' ? record['status'] : error.status || 500;
      const errorTitle =
        typeof record['error'] === 'string'
          ? record['error']
          : typeof record['code'] === 'string'
            ? record['code']
            : error.statusText || 'Error del servidor';
      const message =
        typeof record['message'] === 'string' ? record['message'] : DEFAULT_SERVER_MESSAGE;
      const timestamp =
        typeof record['timestamp'] === 'string' ? record['timestamp'] : currentTimestamp;

      return {
        timestamp,
        status,
        error: errorTitle,
        message,
      };
    }

    return {
      timestamp: currentTimestamp,
      status: error.status || 500,
      error: error.statusText || 'Error del servidor',
      message: error.statusText || DEFAULT_SERVER_MESSAGE,
    };
  }

  // Must be checked before the generic `Error` branch below: `ApiError` extends `Error`.
  // Produced by the core `authInterceptor` when the API Gateway itself answers with
  // `application/problem+json` (e.g. 401/403/404/503) before this interceptor ever sees an
  // `HttpErrorResponse` for that call.
  if (error instanceof ApiError) {
    const { problem } = error;
    return {
      timestamp: currentTimestamp,
      status: problem.status,
      error: problem.title || 'Error del servidor',
      message: problem.detail?.trim() || problem.title?.trim() || DEFAULT_SERVER_MESSAGE,
    };
  }

  if (error instanceof Error) {
    return {
      timestamp: currentTimestamp,
      status: 500,
      error: error.name || 'Error del cliente',
      message: error.message || 'Ocurrió un error inesperado en el cliente.',
    };
  }

  if (typeof error === 'string') {
    const isHtml = isHtmlContent(error);
    return {
      timestamp: currentTimestamp,
      status: 500,
      error: 'Error',
      message: isHtml
        ? 'Se recibió una respuesta de error HTML inesperada.'
        : error.trim() || 'Ocurrió un error inesperado.',
    };
  }

  return {
    timestamp: currentTimestamp,
    status: 500,
    error: 'Error desconocido',
    message: 'Ocurrió un error inesperado en el servicio de administración.',
  };
}
