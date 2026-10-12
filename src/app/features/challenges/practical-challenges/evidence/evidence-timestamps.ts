import { formatDate } from '@angular/common';

/**
 * Display format of every instant of the evidence panel: Angular's localized
 * `medium` (date, time and seconds, so the timeline order is visible), which
 * follows the active language instead of a fixed day/month order.
 */
export const EVIDENCE_TIMESTAMP_FORMAT = 'medium';

/**
 * Formats one backend instant for display with the active language locale.
 * @param value ISO-8601 instant, or null/blank when the wire carried none
 * @param locale locale of the active language (`I18nPort.locale`)
 * @returns the formatted instant, or `?` when there is nothing to format
 */
export function formatEvidenceTimestamp(value: string | null | undefined, locale: string): string {
  return value ? formatDate(value, EVIDENCE_TIMESTAMP_FORMAT, locale) : '?';
}
