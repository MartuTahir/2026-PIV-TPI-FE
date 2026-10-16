import { HttpErrorResponse } from '@angular/common/http';

import { I18nPort } from '../../../../core/i18n';

/** Stable error code the backend puts in the body of a rejected attendance request. */
export function attendanceErrorCode(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) return '';
  const body: unknown = error.error;
  if (typeof body === 'object' && body !== null && 'code' in body) {
    return String(body.code);
  }
  return '';
}

/**
 * User-facing explanation of a rejected attendance request. The backend code picks the message
 * (`courses.attendance.errors.<CODE>`); a status without a dedicated message falls back to a
 * generic one, so the dictionary never has to know every code.
 */
export function attendanceErrorMessage(error: unknown, i18n: I18nPort): string {
  const code = attendanceErrorCode(error);
  const specific = `courses.attendance.errors.${code}`;
  if (code && i18n.has(specific)) return i18n.t(specific);

  if (error instanceof HttpErrorResponse) {
    if (error.status === 403) return i18n.t('courses.attendance.errors.forbidden');
    if (error.status === 409) return i18n.t('courses.attendance.errors.conflict');
  }
  return i18n.t('courses.attendance.errors.generic');
}
