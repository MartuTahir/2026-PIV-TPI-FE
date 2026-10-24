import { HttpErrorResponse } from '@angular/common/http';

import { ApiError, ERROR_MESSAGES } from '../../../core/models/problem-details.model';

/** What a screen says for the HTTP statuses every admin call can fail with. */
const MESSAGE_BY_STATUS: Readonly<Record<number, string>> = {
  0: 'No pudimos conectarnos con el servidor. Revisá tu conexión y probá de nuevo.',
  400: 'Revisá los datos ingresados.',
  401: 'Tu sesión expiró. Iniciá sesión de nuevo.',
  403: 'No tenés permisos para realizar esta acción.',
  404: 'No encontramos lo que buscabas.',
  409: 'Otra persona cambió esto al mismo tiempo. Recargá y volvé a intentar.',
  429: 'Demasiados intentos. Esperá un momento y probá de nuevo.',
};

/** Message for any 5xx: the server failed, and what it said is not for the user. */
const SERVER_FAILURE_MESSAGE = 'El servidor tuvo un problema. Probá de nuevo en unos minutos.';

/** HTTP status of a failed call, whatever shape the error reached the screen in. */
function statusOf(error: unknown): number | null {
  if (error instanceof ApiError) {
    return error.problem.status;
  }
  if (error instanceof HttpErrorResponse) {
    return error.status;
  }
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = error.status;
    return typeof status === 'number' ? status : null;
  }
  return null;
}

/**
 * Like {@link userErrorMessage}, but an {@link ApiError} that carries a `code` is shown as is: the
 * interceptor already resolved its text from `errors.byCode` (or, when the code has no entry, from
 * the status text), in the language the person picked.
 *
 * @param error whatever the failed call threw.
 * @param fallback what to say when nothing more specific applies.
 * @param byStatus texts that replace the default of a status for this screen.
 */
export function codedErrorMessage(
  error: unknown,
  fallback: string,
  byStatus: Readonly<Record<number, string>> = {},
): string {
  return error instanceof ApiError && error.code
    ? error.message
    : userErrorMessage(error, fallback, byStatus);
}

/**
 * The text a screen may show for a failed call.
 *
 * The backend's `detail`, `title` and `message` are never shown: they are written for developers
 * and can carry ids, table names or stack traces. What comes out is, in order, the agreed message
 * of an {@link ApiError} whose type is catalogued, the text for the HTTP status, and `fallback`.
 *
 * @param error whatever the failed call threw.
 * @param fallback what to say when nothing more specific applies; names the action that failed.
 * @param byStatus texts that replace the default of a status for this screen (e.g. a 409 that means
 * something specific here).
 */
export function userErrorMessage(
  error: unknown,
  fallback: string,
  byStatus: Readonly<Record<number, string>> = {},
): string {
  const status = statusOf(error);
  if (status !== null && byStatus[status] !== undefined) {
    return byStatus[status];
  }
  if (
    error instanceof ApiError &&
    error.slug !== null &&
    ERROR_MESSAGES[error.slug] !== undefined
  ) {
    return error.message;
  }
  if (status !== null) {
    if (MESSAGE_BY_STATUS[status] !== undefined) {
      return MESSAGE_BY_STATUS[status];
    }
    if (status >= 500) {
      return SERVER_FAILURE_MESSAGE;
    }
  }
  return fallback;
}
