import { I18nPort } from '../../../../core/i18n';
import { formatCents, toScaleCents } from './grade-scale';
import { CorrectionAnswer } from './manual-correction.models';

/** Precisión de las notas persistidas (CI-69). */
const MAX_DECIMALS = 2;

/** Se conserva el mínimo de 10 para no cambiar la corrección manual existente. */
export const MIN_REASON_LENGTH = 10;

/** Una nota cero también cuenta como previamente asentada. */
export const isAlreadySettled = (item: CorrectionAnswer): boolean =>
  item.currentScore !== null && item.currentScore !== undefined;

/** Valida el motivo obligatorio de una rectificación. */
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

/** Lee una nota decimal con coma o punto, en centésimas. */
export const typedCents = (typed: string): number =>
  Math.round(Number(typed.trim().replace(',', '.')) * 100);

/** Valida rango y precisión en la escala visible del cuestionario. */
export const gradeError = (
  i18n: I18nPort,
  typed: string,
  item: CorrectionAnswer,
): string | null => {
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
