import type { I18nPort } from '../../../../core/i18n';

/** One entry of the `errors[]` of a validation problem+json: which field failed and why. */
export interface RoadmapFieldError {
  field: string;
  /** e.g. `VALIDATION_TOO_SHORT`, `VALIDATION_REQUIRED`. */
  code: string;
  params: Record<string, unknown>;
}

/** What a failed roadmap request may carry for the user, read by shape (adapter errors). */
interface RoadmapErrorDetails {
  detail?: string;
  backendCode?: string;
  fieldErrors?: readonly RoadmapFieldError[];
}

/** Code the backend uses for a request that failed Bean Validation; its `detail` is generic English. */
const VALIDATION_ERROR = 'VALIDATION_ERROR';

/** Length a unit or node name must have (`GraphValidation` of the backend), when the 400 omits it. */
const NAME_MIN_LENGTH = 3;
const NAME_MAX_LENGTH = 80;

/** A UUID anywhere in a text: a backend detail that carries one must not reach the user. */
const UUID_IN_TEXT = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function detailsOf(err: unknown): RoadmapErrorDetails | undefined {
  return typeof err === 'object' && err !== null ? err : undefined;
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' ? value : fallback;
}

/**
 * Message shown to the teacher when a roadmap request fails. It never shows the technical text
 * of the adapter ("Roadmap addActivity failed: …"):
 * - a validation error of the name says what the name needs;
 * - any other backend error shows the backend's own `detail`, which is already in Spanish,
 *   unless it carries a UUID;
 * - otherwise, the translated `fallback` of the operation.
 * @param err error received from the port
 * @param fallback translated message of the operation (e.g. "No se pudo agregar el contenido")
 * @param i18n translation port
 * @returns the message for the toast
 */
export function roadmapErrorMessage(err: unknown, fallback: string, i18n: I18nPort): string {
  const details = detailsOf(err);
  const name = details?.fieldErrors?.find(error => error.field === 'name');
  if (name) {
    return i18n.t('roadmapStore.nameLength', {
      min: numberOr(name.params['min'], NAME_MIN_LENGTH),
      max: numberOr(name.params['max'], NAME_MAX_LENGTH),
    });
  }
  if (details?.backendCode === VALIDATION_ERROR) return fallback;
  const detail = details?.detail?.trim();
  // An empty detail also falls back: ?? would keep the blank string.
  return detail !== undefined && detail.length > 0 && !UUID_IN_TEXT.test(detail)
    ? detail
    : fallback;
}
