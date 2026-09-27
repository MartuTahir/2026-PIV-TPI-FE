import { HttpErrorResponse } from '@angular/common/http';

import { ErrorApi } from './error-api.model';

/**
 * Checks whether a given string appears to be HTML content rather than plain text or JSON.
 */
function isHtmlContent(value: string): boolean {
  const trimmed = value.trim().toLowerCase();
  return (
    trimmed.startsWith('<!doctype html') ||
    trimmed.startsWith('<html') ||
    trimmed.includes('<head') ||
    trimmed.includes('<body') ||
    /<(html|head|body|div|p|span|table|h[1-6])(\s|>)/i.test(trimmed) ||
    /<\/(html|head|body|div|p|span|table|h[1-6])>/i.test(trimmed)
  );
}

/**
 * Strips internal Angular client strings (e.g. "Http failure response for http://...") from error messages.
 */
function sanitizeErrorMessage(message: string | undefined, defaultMessage: string): string {
  if (!message || message.startsWith('Http failure response for ')) {
    return defaultMessage;
  }
  return message;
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
        error: 'Network Error',
        message:
          'Unable to connect to the administration server. Please verify your network connection or try again later.',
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
      const isHtml = isHtmlContent(error.error);
      return {
        timestamp: currentTimestamp,
        status: error.status || 500,
        error: error.statusText || 'Server Error',
        message: isHtml
          ? `Unexpected HTML response received from administration service (HTTP ${error.status || 500}).`
          : error.error.trim() ||
            sanitizeErrorMessage(error.message, 'An unexpected server error occurred.'),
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
            : error.statusText || 'Server Error';
      const message =
        typeof record['message'] === 'string'
          ? record['message']
          : sanitizeErrorMessage(error.message, 'An unexpected server error occurred.');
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
      error: error.statusText || 'Server Error',
      message: sanitizeErrorMessage(
        error.message,
        error.statusText || 'An unexpected server error occurred.',
      ),
    };
  }

  if (error instanceof Error) {
    return {
      timestamp: currentTimestamp,
      status: 500,
      error: error.name || 'Client Error',
      message: error.message || 'An unexpected client error occurred.',
    };
  }

  if (typeof error === 'string') {
    const isHtml = isHtmlContent(error);
    return {
      timestamp: currentTimestamp,
      status: 500,
      error: 'Error',
      message: isHtml
        ? 'Unexpected HTML error response received.'
        : error.trim() || 'An unexpected error occurred.',
    };
  }

  return {
    timestamp: currentTimestamp,
    status: 500,
    error: 'Unknown Error',
    message: 'An unexpected error occurred in the administration service.',
  };
}
