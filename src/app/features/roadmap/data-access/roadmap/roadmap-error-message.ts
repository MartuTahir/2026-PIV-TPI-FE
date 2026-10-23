import type { I18nPort } from '../../../../core/i18n';
import { roadmapErrorKey } from '../course-roadmaps/course-roadmaps.models';

/** One entry of the `errors[]` of a validation problem+json: which field failed and why. */
export interface RoadmapFieldError {
  field: string;
  /** e.g. `VALIDATION_TOO_SHORT`, `VALIDATION_REQUIRED`. */
  code: string;
  params: Record<string, unknown>;
}

/** What a failed roadmap request may carry for the user, read by shape (adapter errors). */
interface RoadmapErrorDetails {
  status?: number;
  /** Slug of the problem `type`, or the body `code` when the type carries none. */
  code?: string;
  backendCode?: string;
  fieldErrors?: readonly RoadmapFieldError[];
}

/** Code the backend uses for a request that failed Bean Validation; its `detail` is generic English. */
const VALIDATION_ERROR = 'VALIDATION_ERROR';

/** Length a unit or node name must have (`GraphValidation` of the backend), when the 400 omits it. */
const NAME_MIN_LENGTH = 3;
const NAME_MAX_LENGTH = 80;

/**
 * Business codes the roadmap service (or this adapter) answers with, and the key of the
 * translated explanation of each. Read from `backendCode` and from `code`, before the status.
 */
const BUSINESS_ERRORS: Readonly<Record<string, string>> = {
  ROADMAP_NODE_DUPLICATE_NAME: 'roadmapStore.errorDuplicateName',
  ROADMAP_NODE_HAS_PROGRESS: 'roadmapStore.errorHasProgress',
  ROADMAP_NODE_NOT_FOUND: 'roadmapStore.errorNotFound',
  ROADMAP_SECTION_NOT_FOUND: 'roadmapStore.errorNotFound',
  'node.not-found': 'roadmapStore.errorNotFound',
  'section.not-found': 'roadmapStore.errorNotFound',
  'section.cannot-move': 'roadmapStore.errorCannotMove',
  'node.cannot-move': 'roadmapStore.errorCannotMove',
  'node.rule-combined': 'roadmapStore.errorRuleCombined',
};

/** Statuses that say the request may work later: timeout, too early, throttled, server, network. */
function isTemporary(status: number): boolean {
  return status === 0 || status === 408 || status === 425 || status >= 429;
}

/** Key of the explanation for a code, from this map or from the roadmap management ones. */
function businessKeyOf(code: string | undefined): string | undefined {
  if (code === undefined) return undefined;
  if (BUSINESS_ERRORS[code]) return BUSINESS_ERRORS[code];
  const managed = roadmapErrorKey(code);
  return managed.endsWith('.unknown') ? undefined : managed;
}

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
 * - a business code the roadmap service answers with gets its own translated explanation;
 * - a 401, 403, 404, 409 and a temporary failure (network, 408, 425, 429, 5xx) say what to do;
 * - otherwise, the translated `fallback` of the operation.
 * The backend's own `detail` is never shown: it may name internal entities, carry ids or be in
 * English.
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
  const business = businessKeyOf(details?.backendCode) ?? businessKeyOf(details?.code);
  if (business) return i18n.t(business);
  if (details?.status === undefined) return fallback;
  switch (details.status) {
    case 401:
      return i18n.t('roadmapStore.errorSession');
    case 403:
      return i18n.t('roadmapStore.errorForbidden');
    case 404:
      return i18n.t('roadmapStore.errorNotFound');
    case 409:
      return i18n.t('roadmapStore.errorConflict');
    default:
      return isTemporary(details.status) ? i18n.t('roadmapStore.errorUnavailable') : fallback;
  }
}
