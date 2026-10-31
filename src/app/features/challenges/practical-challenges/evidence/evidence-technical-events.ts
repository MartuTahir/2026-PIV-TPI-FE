import type { TimelineItem } from './evidence-panel.models';

/**
 * Event types that say the capture was working, not what the student did: they fill the chronology and
 * hide the facts that matter. They are hidden by default in the list and one switch shows them; nothing
 * is removed from the evidence.
 */
export const TECHNICAL_EVENT_TYPES: ReadonlySet<string> = new Set([
  'HEARTBEAT',
  'FILE_SNAPSHOT',
  'REDACTION_APPLIED',
  'BUFFER_RESUMED',
  'GIT_FETCH',
]);

/** The trigger of a push the client made on its own schedule, not because the student asked. */
export const AUTO_PERIODIC_TRIGGER = 'AUTO_PERIODIC';

/** Whether the row is capture bookkeeping: a technical type or a push the client made by itself. */
export function isTechnicalEvent(item: Pick<TimelineItem, 'type' | 'preview'>): boolean {
  if (TECHNICAL_EVENT_TYPES.has(item.type)) return true;
  return item.type === 'GIT_PUSH_ACCEPTED' && item.preview?.detail === AUTO_PERIODIC_TRIGGER;
}
