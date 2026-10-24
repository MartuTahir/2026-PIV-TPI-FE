import { I18nPort } from '../../../../core/i18n';
import { failureAnswer } from '../../../course-calibration/data-access/calibration.models';

/**
 * What a failed write of the institutional golden set means for the admin, the same in the list
 * and in a version: a 409 is the action's own conflict (when it has a text), a 403 a missing role,
 * anything else the generic failure.
 *
 * @param failure what the write failed with
 * @param i18n the active language
 * @param conflictKey the text of a 409, if the action has one
 * @returns the readable message
 */
export function describeGoldenSetFailure(
  failure: unknown,
  i18n: I18nPort,
  conflictKey?: string,
): string {
  const status = failureAnswer(failure)?.status;
  return i18n.t(
    status === 409 && conflictKey
      ? conflictKey
      : status === 403
        ? 'admin.goldenSetCases.errors.forbidden'
        : 'admin.goldenSetCases.errors.generic',
  );
}
