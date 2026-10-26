import { I18nParams, I18nPort } from '../../../../core/i18n';

import { FeedbackItem } from './attempt-feedback.models';

/** Prefix of the dictionary entries of the stable finding codes. */
const CODE_KEY_PREFIX = 'practicalReview.findingCodes.';

function paramsOf(item: FeedbackItem): I18nParams {
  return Object.fromEntries(
    Object.entries(item.params ?? {}).map(([name, value]) => [
      name,
      typeof value === 'number' ? value : String(value),
    ]),
  );
}

/**
 * Text of a finding. One that carries a stable `code` is written from that code and its `params`;
 * one without a code shows the message the back sent, which for legacy findings may be in another
 * language and is shown as stored. It never branches on text.
 */
export function findingText(i18n: I18nPort, item: FeedbackItem): string {
  if (item.code === 'PRACTICAL_FEEDBACK_ALL_CASES_PASSED' && item.params?.['total'] === 1) {
    return i18n.t('practicalReview.findings.singleCasePassed');
  }
  const key = item.code ? `${CODE_KEY_PREFIX}${item.code}` : null;
  if (key && i18n.has(key)) return i18n.t(key, paramsOf(item));
  const message = item.message?.trim();
  if (message) return message;
  return i18n.t('practicalReview.findings.noText');
}

/** `File.java · method() · line 12`, or null when the finding points nowhere. */
export function findingLocation(i18n: I18nPort, item: FeedbackItem): string | null {
  const parts: string[] = [];
  if (item.file) parts.push(item.file);
  if (item.method) parts.push(`${item.method}()`);
  if (item.line !== null && item.line !== undefined) {
    parts.push(i18n.t('practicalReview.findings.line', { line: item.line }));
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}
