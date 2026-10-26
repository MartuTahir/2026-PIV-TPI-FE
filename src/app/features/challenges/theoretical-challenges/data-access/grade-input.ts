import { I18nPort } from '../../../../core/i18n';

import { formatCents, GradeScale, toScaleCents } from './grade-scale';

/** The two decimals the service keeps for every score (CI-69). */
export const MAX_DECIMALS = 2;

/** What a grade needs to be validated: the question's maximum (out of 100) and the scale it is read in. */
export interface GradedQuestion {
  readonly points: number;
  readonly gradeScale: GradeScale;
}

/**
 * Reads a grade typed in the content's scale, with "," or "." as decimal separator.
 * @param typed what the professor typed
 * @returns the grade in cents of the scale, e.g. 225 for "2,25"
 */
export const typedCents = (typed: string): number =>
  Math.round(Number(typed.trim().replace(',', '.')) * 100);

/**
 * Validates a grade typed in the content's scale. It compares in cents, like
 * the rest of the slice, so the maximum is the same one the card shows.
 * @param i18n translation port, read in the active language
 * @param typed what the professor typed
 * @param item the question being graded
 * @returns the error message, or null when the grade can be sent
 */
export const gradeError = (i18n: I18nPort, typed: string, item: GradedQuestion): string | null => {
  const text = typed.trim().replace(',', '.');
  if (!text) {
    return i18n.t('manualCorrection.validation.gradeRequired');
  }
  const cents = typedCents(text);
  const maxCents = toScaleCents(item.points, item.gradeScale);
  if (!Number.isFinite(cents) || cents < 0 || cents > maxCents) {
    return i18n.t('manualCorrection.validation.gradeRange', {
      max: formatCents(maxCents, i18n.locale()),
    });
  }
  const decimals = text.includes('.') ? text.split('.')[1].length : 0;
  return decimals > MAX_DECIMALS ? i18n.t('manualCorrection.validation.gradeDecimals') : null;
};
