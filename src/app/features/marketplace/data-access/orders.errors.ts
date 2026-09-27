import { HttpErrorResponse } from '@angular/common/http';

import { mapApiError } from './catalog-manage.service';

const CONNECTION_MESSAGE = 'No pudimos conectar con el mercado. Probá de nuevo en unos segundos.';
const GENERIC_MESSAGE = 'No pudimos procesar la compra.';

/** True when the request may not have reached tpi-market or was not processed by it. */
function isTransientFailure(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500);
}

/** Translates a failed purchase request into a student-facing message. */
export function purchaseErrorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return GENERIC_MESSAGE;
  }
  if (isTransientFailure(error)) {
    return CONNECTION_MESSAGE;
  }
  switch (error.status) {
    case 403:
      return 'Tenés que estar inscripto en el curso para comprar en su vitrina.';
    case 404:
      return 'Esta oferta ya no está disponible.';
    case 409:
      return mapApiError(error).detail ?? 'La oferta no está disponible en este momento.';
    default:
      return GENERIC_MESSAGE;
  }
}

/**
 * Decides whether a retry must keep the previous idempotency key.
 *
 * tpi-market replays the original `202` when it receives the same key with the
 * same content, so the key is reused only when the request may not have reached
 * (status 0) or been processed by (5xx) the server: retrying with it can never
 * create a second order. Any 4xx is a terminal answer for that attempt (a 409
 * may even mean the key is already bound to a different purchase), so the next
 * attempt needs a fresh key.
 */
export function shouldReuseIdempotencyKey(error: unknown): boolean {
  return isTransientFailure(error);
}
