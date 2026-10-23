import { HttpErrorResponse } from '@angular/common/http';

import { I18nPort } from '../../../core/i18n';
import {
  ApiError,
  errorStatusMessageKey,
  resolveErrorMessage,
} from '../../../core/models/problem-details.model';

/**
 * Turn a survey load or submission failure into a message the student can act on.
 *
 * The text comes from the shared error contract (`errors.byCode`, `byType`,
 * `byStatus`, see `resolveErrorMessage`), so a status or a `code` reads the same
 * on every screen; an answer that is not Problem Details gets the shared text
 * of its status. When neither applies (field validation, a service without
 * `code`, a network failure) the screen's own copy is used. The backend
 * `detail`/`message` and the HTTP status line are never shown.
 */
export function surveyErrorMessage(error: unknown, i18n: I18nPort, fallbackKey: string): string {
  if (error instanceof ApiError) {
    // Without a `code` or an agreed type the contract only has a generic status text: the screen's is better.
    if (error.hidesServerDetail) return i18n.t(fallbackKey);
    return resolveErrorMessage(i18n, error.problem, error.slug) ?? i18n.t(fallbackKey);
  }
  // A gateway or legacy answer that is not Problem Details still has a status worth telling.
  const statusKey =
    error instanceof HttpErrorResponse && error.status > 0
      ? errorStatusMessageKey(error.status)
      : '';
  return statusKey && i18n.has(statusKey) ? i18n.t(statusKey) : i18n.t(fallbackKey);
}
