import { HttpErrorResponse } from '@angular/common/http';

import { I18nPort } from '../../../core/i18n';
import { errorBody, userErrorMessage } from '../../../core/http/user-error-message';
import { ApiError } from '../../../core/models/problem-details.model';

/**
 * The generic helpers live in core (`core/http/user-error-message.ts`) so every feature uses the
 * same rule; they are re-exported here for the course screens that already import them.
 */
export {
  errorCode,
  errorCodeMessage as courseCodeMessage,
  errorStatus,
  userErrorMessage,
} from '../../../core/http/user-error-message';

/** Whether the request never got an answer: offline, timeout or blocked (status 0). */
export function isConnectionFailure(error: unknown): boolean {
  if (error instanceof HttpErrorResponse) return error.status === 0;
  if (error instanceof ApiError) return error.problem.status === 0;
  return false;
}

/**
 * Message of a one-off action whose request skips the global toast, so the screen toasts it. A
 * dropped connection says so, like the global toast would; anything else reads its code or status.
 */
export function actionErrorMessage(error: unknown, i18n: I18nPort): string {
  return isConnectionFailure(error) ? i18n.t('errors.connection') : userErrorMessage(error, i18n);
}

/** Reasons the backend answers in `code` (and as the `type` slug) when a name is taken (409). */
export type NameConflict =
  'COURSE_BASE_NAME_TAKEN' | 'COURSE_BASE_SHORT_NAME_TAKEN' | 'COURSE_COHORT_NAME_TAKEN';

const NAME_CONFLICTS: readonly NameConflict[] = [
  'COURSE_BASE_NAME_TAKEN',
  'COURSE_BASE_SHORT_NAME_TAKEN',
  'COURSE_COHORT_NAME_TAKEN',
];

/**
 * Detail sent by the backend, or the fallback. Only for matching services that do not send a
 * specific `code` yet: never show it, it can carry technical ids.
 */
export function errorDetail(error: unknown, fallback: string): string {
  const body = errorBody(error);
  const detail = body?.['detail'] ?? body?.['message'];
  return typeof detail === 'string' && detail.trim() ? detail : fallback;
}

/**
 * Which name the backend reported as taken. Reads the stable reason (the `type` slug or `code`),
 * never the detail text, so a change of wording on the backend does not break it.
 */
export function nameConflictOf(error: unknown): NameConflict | null {
  const body = errorBody(error);
  const type = body?.['type'];
  const fromType =
    typeof type === 'string' ? type.split('/').pop()?.toUpperCase().replace(/-/g, '_') : undefined;
  const code = body?.['code'];
  return NAME_CONFLICTS.find(conflict => conflict === fromType || conflict === code) ?? null;
}
