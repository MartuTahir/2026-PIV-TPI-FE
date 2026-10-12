import { HttpErrorResponse } from '@angular/common/http';

import { I18nPort } from '../../../../core/i18n';
import { PendingByContent } from './manual-correction.models';

/**
 * The message of the 409 the service answers when a grade arrives after the
 * correction deadline (HU82). The engine already closed the attempt without a
 * grade, so the answer leaves the queue for good.
 */
export const CORRECTION_EXPIRED_MESSAGE = 'vencio el plazo de correccion';

const MS_PER_HOUR = 3_600_000;
const HOURS_PER_DAY = 24;

/** From this many hours on, the time left reads in days. */
const HOURS_BEFORE_DAYS = 48;

/**
 * Says how long is left until a correction deadline, in plain words.
 * @param i18n translation port, read in the active language
 * @param dueAt the deadline, as the service sends it (ISO-8601 UTC)
 * @param now the current instant
 * @returns e.g. "en 5 h", "en 3 días", "en menos de 1 h" or "ya venció"
 */
export const formatTimeLeft = (i18n: I18nPort, dueAt: string, now: Date): string => {
  const hours = Math.floor((new Date(dueAt).getTime() - now.getTime()) / MS_PER_HOUR);
  if (new Date(dueAt).getTime() <= now.getTime()) {
    return i18n.t('manualCorrection.timeLeft.expired');
  }
  if (hours < 1) {
    return i18n.t('manualCorrection.timeLeft.lessThanHour');
  }
  if (hours < HOURS_BEFORE_DAYS) {
    return i18n.t('manualCorrection.timeLeft.hours', { hours });
  }
  return i18n.t('manualCorrection.timeLeft.days', { days: Math.floor(hours / HOURS_PER_DAY) });
};

/**
 * The closest deadline among the professor's contents. Each answer only says
 * whether it is due soon (HU56: its own instant would tell answers of the same
 * submission apart), so the concrete deadline comes from the counts by content.
 * @param counts the pending counts by content
 * @returns the closest deadline, or null if none has one
 */
export const earliestDueAt = (counts: readonly PendingByContent[]): string | null =>
  counts
    .map(count => count.nextDueAt)
    .filter((dueAt): dueAt is string => dueAt !== null && dueAt !== undefined)
    .reduce<string | null>(
      (earliest, dueAt) =>
        earliest === null || new Date(dueAt).getTime() < new Date(earliest).getTime()
          ? dueAt
          : earliest,
      null,
    );

/**
 * Whether a failed grade means the correction deadline already passed.
 * @param error the failed `POST /corrections/{id}`
 * @returns true for the deadline 409, false for any other error
 */
export const isCorrectionExpired = (error: HttpErrorResponse): boolean =>
  error.status === 409 &&
  (error.error as { message?: string } | null)?.message === CORRECTION_EXPIRED_MESSAGE;
