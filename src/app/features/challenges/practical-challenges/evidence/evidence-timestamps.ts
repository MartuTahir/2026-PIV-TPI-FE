import { formatDate } from '@angular/common';

/**
 * Display format of every instant of the evidence panel: local time, seconds
 * included, because the timeline orders events seconds apart.
 */
export const EVIDENCE_TIMESTAMP_FORMAT = 'dd/MM/yyyy HH:mm:ss';

/**
 * Formats one backend instant for display with the active language locale.
 * @param value ISO-8601 instant, or null/blank when the wire carried none
 * @param locale locale of the active language (`I18nPort.locale`)
 * @returns the formatted instant, or `?` when there is nothing to format
 */
export function formatEvidenceTimestamp(value: string | null | undefined, locale: string): string {
  return value ? formatDate(value, EVIDENCE_TIMESTAMP_FORMAT, locale) : '?';
}
