import type { UserNotification } from '../../../notifications/data-access/models/notification.model';

/** Coordinates carried by a BADGE_AWARDED bell notification. */
export interface BadgeAwardNotification {
  readonly courseId: string;
  readonly badgeId: string;
}

/** Reads both canonical snake_case and already converted camelCase action payloads. */
export function badgeAwardNotificationOf(
  notification: UserNotification,
): BadgeAwardNotification | null {
  if (notification.notificationType !== 'BADGE_AWARDED') return null;
  const payload = parsePayload(notification.actionPayload);
  if (!payload) return null;
  const courseId = stringField(
    payload,
    'courseId',
    'course_id',
    'courseCohortId',
    'course_cohort_id',
  );
  const badgeId = stringField(payload, 'badgeId', 'badge_id');
  return courseId && badgeId ? { courseId, badgeId } : null;
}

function parsePayload(value: UserNotification['actionPayload']): Record<string, unknown> | null {
  if (typeof value === 'object' && value !== null) return value;
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function stringField(payload: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = payload[key];
    if (typeof value === 'string' && value.trim()) return value;
  }
  return null;
}
