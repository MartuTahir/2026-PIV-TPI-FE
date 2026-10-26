import { I18nPort } from '../../../../core/i18n';
import { CorrectionAnswer } from './manual-correction.models';

/** Minimum characters of the reason when modifying a grade; kept at 10 so the manual correction does not change. */
export const MIN_REASON_LENGTH = 10;

/** A zero grade also counts as previously settled. */
export const isAlreadySettled = (item: CorrectionAnswer): boolean =>
  item.currentScore !== null && item.currentScore !== undefined;

/**
 * Validates the reason that is required to modify an already settled grade.
 * The grade itself is validated by `gradeError` in `grade-input.ts`, the single source of that rule.
 * @param i18n translation port, read in the active language
 * @param reason typed reason
 * @param isSettled whether the grade was already settled before
 * @returns the error message, or null when it can be sent
 */
export const reasonError = (
  i18n: I18nPort,
  reason: string | null | undefined,
  isSettled: boolean,
): string | null => {
  if (!isSettled) {
    return null;
  }
  const trimmed = (reason ?? '').trim();
  if (!trimmed) {
    return i18n.t('manualCorrection.validation.reasonRequired');
  }
  if (trimmed.length < MIN_REASON_LENGTH) {
    return i18n.t('manualCorrection.validation.reasonTooShort', { min: MIN_REASON_LENGTH });
  }
  if (!/[a-zA-Z0-9áéíóúÁÉÍÓÚñÑ]/.test(trimmed)) {
    return i18n.t('manualCorrection.validation.reasonInvalid');
  }
  return null;
};
