import type { I18nPort } from '../../../core/i18n';

import { courseCodeMessage, errorStatus, userErrorMessage } from './http-error.utils';

/** Maps a failed content request to a safe, localized message for the owning screen. */
export function contentErrorMessage(error: unknown, i18n: I18nPort): string {
  const specific = courseCodeMessage(error, i18n);
  if (specific) return specific;
  const status = errorStatus(error);
  if (status === 403) return i18n.t('courses.sectionSettings.errors.contentForbidden');
  if (status === 400) return i18n.t('courses.sectionSettings.errors.contentInvalid');
  return userErrorMessage(error, i18n, i18n.t('courses.sectionSettings.errors.contentGeneric'));
}
