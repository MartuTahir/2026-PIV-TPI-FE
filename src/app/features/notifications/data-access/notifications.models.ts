import type { ArcadeTone } from '@2026-p4-fe/ui';
import type { UserNotification, UserNotificationsPage } from './models/notification.model';

/**
 * Domain model representing an in-app user notification item.
 * Conforms to the backend UserNotificationDTO contract.
 */
export type UserNotificationItem = UserNotification;

/**
 * Paginated response from the user notifications query endpoint.
 * Conforms to UserNotificationsResponse from the backend.
 */
export type UserNotificationsPageResponse = UserNotificationsPage;

/**
 * Identifies whether a notification is an urgent data retention alert (US G02).
 * Checks for legal retention keywords or admin retention actions.
 *
 * @param notification notification item to inspect.
 * @returns true if the notification is a data retention alert.
 */
export function isRetentionAlert(notification: UserNotificationItem): boolean {
  if (!notification) {
    return false;
  }
  const title = (notification.title ?? '').toLowerCase();
  const body = (notification.body ?? '').toLowerCase();
  const target = (notification.targetUrl ?? '').toLowerCase();

  return (
    title.includes('conservación') ||
    title.includes('conservacion') ||
    title.includes('vencimiento') ||
    title.includes('preaviso') ||
    title.includes('retención') ||
    title.includes('retencion') ||
    body.includes('conservación') ||
    body.includes('conservacion') ||
    body.includes('plazo legal') ||
    body.includes('eliminación definitiva') ||
    body.includes('eliminacion definitiva') ||
    body.includes('5 años') ||
    body.includes('90 días') ||
    body.includes('90 dias') ||
    target.includes('/admin/retention')
  );
}

/**
 * Returns the appropriate visual arcade tone for a notification.
 * Urgent retention alerts receive 'red' or 'gold', while regular items are 'neutral'.
 *
 * @param notification notification item to evaluate.
 * @returns ArcadeTone appropriate for badges and visual callouts.
 */
export function getAlertTone(notification: UserNotificationItem): ArcadeTone {
  if (!isRetentionAlert(notification)) {
    return 'neutral';
  }
  const text = `${notification.title ?? ''} ${notification.body ?? ''}`.toLowerCase();

  // If 90-day preaviso warning, use gold
  if (text.includes('preaviso') || text.includes('90 d') || text.includes('90d')) {
    return 'gold';
  }

  // If final 5-year expiration, use red (maximum urgency)
  if (text.includes('vencimiento') || text.includes('5 años') || text.includes('5a')) {
    return 'red';
  }
  return 'gold';
}
