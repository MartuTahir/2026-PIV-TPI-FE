import { Tone } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../core/i18n';
import { BreakerState, CorpusDataset, NOT_A_VIOLATION, Severity } from './moderation.models';

const L = 'admin.moderation';

/**
 * @param i18n translations
 * @param category corpus category (`insult_context`)
 * @returns its name for people, or the raw name when it has none (e.g. a category a new language
 *   brings before its text is written)
 */
export function categoryLabel(i18n: I18nPort, category: string): string {
  const key = `${L}.categories.${category}`;
  return i18n.has(key) ? i18n.t(key) : category;
}

/**
 * @param i18n translations
 * @param target provider category (`INSULT`) or `none`
 * @returns the target for people
 */
export function targetLabel(i18n: I18nPort, target: string): string {
  if (target === NOT_A_VIOLATION) return i18n.t(`${L}.policy.map.none`);
  return target;
}

export function severityLabel(i18n: I18nPort, severity: Severity): string {
  return i18n.t(`${L}.severity.${severity}`);
}

/** Badge tone of a severity: the text always says it too, color is never the only cue. */
export function severityTone(severity: Severity): Tone {
  switch (severity) {
    case 'HIGH':
      return 'danger';
    case 'MEDIUM':
      return 'gold';
    default:
      return 'neutral';
  }
}

export function datasetLabel(i18n: I18nPort, dataset: CorpusDataset): string {
  return i18n.t(`${L}.dataset.${dataset}`);
}

/**
 * @param breaker circuit breaker state as llm-service reports it
 * @returns tone of the badge: closed is healthy, half-open is being retried, open is cut off
 */
export function breakerTone(breaker: BreakerState | null): Tone {
  switch (breaker) {
    case 'CLOSED':
      return 'success';
    case 'HALF_OPEN':
      return 'gold';
    case 'OPEN':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function breakerLabel(i18n: I18nPort, breaker: BreakerState | null): string {
  const key = `${L}.breaker.${breaker ?? 'UNKNOWN'}`;
  return i18n.has(key) ? i18n.t(key) : (breaker ?? i18n.t(`${L}.breaker.UNKNOWN`));
}

/**
 * @param i18n translations
 * @param mode routing mode llm-service reports
 * @param short the one-word name instead of the explanation
 * @returns the mode for people
 */
export function routingModeLabel(i18n: I18nPort, mode: string, short = false): string {
  const key = `${L}.routing.${short ? 'short.' : ''}${mode}`;
  return i18n.has(key) ? i18n.t(key) : mode;
}

/**
 * @param i18n translations
 * @param reason why the last completion run stopped (`RATE_LIMITED`, `PROVIDER_DOWN`...)
 * @returns the reason in plain language
 */
export function stoppedReasonLabel(i18n: I18nPort, reason: string): string {
  const key = `${L}.policy.responses.stopped.${reason}`;
  return i18n.has(key) ? i18n.t(key) : i18n.t(`${L}.policy.responses.stopped.OTHER`);
}

/**
 * @param id actor UUID as stored in the audit
 * @returns the first block, enough to tell admins apart without showing a raw id
 */
export function shortActor(id: string | null): string {
  return id ? id.split('-')[0] : '—';
}

/**
 * @param part blocked cases
 * @param whole cases that had to be blocked
 * @returns the share as a whole percentage, 0 when nothing had to be blocked
 */
export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}
