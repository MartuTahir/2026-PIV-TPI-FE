import { formatDate } from '@angular/common';

/**
 * Display format of every instant of the evidence panel: Angular's localized
 * `medium` (date, time and seconds, so the timeline order is visible), which
 * follows the active language instead of a fixed day/month order.
 */
export const EVIDENCE_TIMESTAMP_FORMAT = 'medium';

/**
 * Display format of the chart ticks: time only, without seconds. The full
 * `medium` instant is far too wide for a tick label and the labels overlapped
 * each other on the axis.
 */
export const EVIDENCE_TICK_FORMAT = 'shortTime';

/**
 * Formats one backend instant for display with the active language locale.
 * @param value ISO-8601 instant, or null/blank when the wire carried none
 * @param locale locale of the active language (`I18nPort.locale`)
 * @returns the formatted instant, or `?` when there is nothing to format
 */
export function formatEvidenceTimestamp(value: string | null | undefined, locale: string): string {
  return value ? formatDate(value, EVIDENCE_TIMESTAMP_FORMAT, locale) : '?';
}

/**
 * Formats one backend instant as its time with seconds, for the rows of the trail,
 * where the date is already given by the attempt.
 * @param value ISO-8601 instant, or null/blank when the wire carried none
 * @param locale locale of the active language (`I18nPort.locale`)
 * @returns the formatted time, or `?` when there is nothing to format
 */
export function formatEvidenceTime(value: string | null | undefined, locale: string): string {
  return value ? formatDate(value, 'mediumTime', locale) : '?';
}

/**
 * Formats one backend instant as a short time, for the chart ticks.
 * @param value ISO-8601 instant
 * @param locale locale of the active language (`I18nPort.locale`)
 * @returns the formatted time
 */
export function formatEvidenceTick(value: string, locale: string): string {
  return formatDate(value, EVIDENCE_TICK_FORMAT, locale);
}
