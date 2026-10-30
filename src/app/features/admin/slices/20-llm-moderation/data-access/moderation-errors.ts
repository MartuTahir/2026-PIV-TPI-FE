import { ApiError, httpStatusOf } from '../../../../../core/models/problem-details.model';
import { I18nPort } from '../../../../../core/i18n';

/**
 * @param error what a moderation call failed with
 * @returns the contract code (`LLM_MODERATION_EXAM_NOT_MET`), or `null`
 */
export function errorCode(error: unknown): string | null {
  return error instanceof ApiError ? error.code : null;
}

/**
 * Text for a failed moderation call. The auth interceptor already resolved the text of the
 * contract code (`errors.byCode.*`); without one, a plain message by status.
 *
 * @param i18n translations
 * @param error what the call failed with
 * @returns what to tell the admin
 */
export function errorText(i18n: I18nPort, error: unknown): string {
  if (error instanceof ApiError && error.code) return error.message;
  const status = httpStatusOf(error);
  if (status === 403) return i18n.t('admin.moderation.common.forbidden');
  if (status === 0 || status === null || status >= 500) {
    return i18n.t('admin.moderation.common.serviceDown');
  }
  return error instanceof ApiError ? error.message : i18n.t('admin.moderation.common.unexpected');
}
