import { HttpErrorResponse } from '@angular/common/http';

import { I18nPort } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { courseCodeMessage, isConnectionFailure } from '../http-error.utils';

/**
 * Status of a rejected attendance request. `authInterceptor` turns problem bodies into an
 * `ApiError`, so the status lives in `problem`; a raw `HttpErrorResponse` carries it directly.
 */
function attendanceErrorStatus(error: unknown): number {
  if (error instanceof ApiError) return error.problem.status;
  if (error instanceof HttpErrorResponse) return error.status;
  return 0;
}

/** Stable error code the backend puts in the body of a rejected attendance request. */
export function attendanceErrorCode(error: unknown): string {
  let body: unknown;
  if (error instanceof ApiError) body = error.problem;
  else if (error instanceof HttpErrorResponse) body = error.error;
  else return '';
  if (typeof body === 'object' && body !== null && 'code' in body) {
    return String(body.code);
  }
  return '';
}

/**
 * User-facing explanation of a rejected attendance request. The backend code picks the message
 * from the shared dictionary (`errors.byCode.<CODE>`); a status without a dedicated message falls
 * back to a generic one, so the dictionary never has to know every code.
 */
export function attendanceErrorMessage(error: unknown, i18n: I18nPort): string {
  const specific = courseCodeMessage(error, i18n);
  if (specific) return specific;
  if (isConnectionFailure(error)) return i18n.t('errors.connection');

  const status = attendanceErrorStatus(error);
  if (status === 403) return i18n.t('courses.attendance.errors.forbidden');
  if (status === 409) return i18n.t('courses.attendance.errors.conflict');
  return i18n.t('courses.attendance.errors.generic');
}
