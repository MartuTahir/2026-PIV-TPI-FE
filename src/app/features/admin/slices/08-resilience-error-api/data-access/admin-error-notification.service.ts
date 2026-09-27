import { computed, Injectable, signal } from '@angular/core';

import { isErrorApi } from './error-api.adapter';
import { AdminNotification, ErrorApi } from './error-api.model';

let fallbackIdCounter = 0;

/**
 * Generates a unique identifier for notifications across runtime environments.
 */
function generateNotificationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  fallbackIdCounter = (fallbackIdCounter + 1) % 1_000_000;
  return `admin-notif-${Date.now()}-${fallbackIdCounter}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Maximum number of active notifications kept in memory to prevent DOM bloating and memory leaks.
 */
export const MAX_NOTIFICATIONS = 5;

/**
 * Service managing active notifications and backoffice error states.
 * Operates strictly with Angular Signals in a Zoneless-ready architecture.
 */
@Injectable({
  providedIn: 'root',
})
export class AdminErrorNotificationService {
  /**
   * Immutable signal collection of active administrative notifications.
   */
  readonly notifications = signal<readonly AdminNotification[]>([]);

  /**
   * Computed signal projecting the most recently received active error notification, if any (LIFO).
   */
  readonly activeError = computed(
    () =>
      [...this.notifications()].reverse().find(notification => notification.type === 'error') ??
      null,
  );

  /**
   * Pushes an error notification into the active queue.
   * Accepts either an adapted `ErrorApi` or a direct string message.
   */
  showError(error: ErrorApi | string, title?: string): void {
    const isErrorObject = isErrorApi(error);
    const resolvedTitle = title ?? (isErrorObject ? error.error : 'Error');
    const resolvedMessage = isErrorObject ? error.message : error;
    const resolvedStatus = isErrorObject ? error.status : undefined;
    const resolvedTimestamp = isErrorObject ? error.timestamp : new Date().toISOString();

    const notification: AdminNotification = {
      id: generateNotificationId(),
      type: 'error',
      title: resolvedTitle,
      message: resolvedMessage,
      status: resolvedStatus,
      timestamp: resolvedTimestamp,
    };

    this.notifications.update(current => [...current, notification].slice(-MAX_NOTIFICATIONS));
  }

  /**
   * Pushes a success notification into the active queue.
   */
  showSuccess(message: string, title?: string): void {
    const notification: AdminNotification = {
      id: generateNotificationId(),
      type: 'success',
      title: title ?? 'Success',
      message,
      timestamp: new Date().toISOString(),
    };

    this.notifications.update(current => [...current, notification].slice(-MAX_NOTIFICATIONS));
  }

  /**
   * Pushes a warning notification into the active queue.
   */
  showWarning(message: string, title?: string): void {
    const notification: AdminNotification = {
      id: generateNotificationId(),
      type: 'warning',
      title: title ?? 'Warning',
      message,
      timestamp: new Date().toISOString(),
    };

    this.notifications.update(current => [...current, notification].slice(-MAX_NOTIFICATIONS));
  }

  /**
   * Pushes an informational notification into the active queue.
   */
  showInfo(message: string, title?: string): void {
    const notification: AdminNotification = {
      id: generateNotificationId(),
      type: 'info',
      title: title ?? 'Information',
      message,
      timestamp: new Date().toISOString(),
    };

    this.notifications.update(current => [...current, notification].slice(-MAX_NOTIFICATIONS));
  }

  /**
   * Dismisses a notification by its unique ID.
   */
  dismiss(id: string): void {
    this.notifications.update(current => current.filter(notification => notification.id !== id));
  }

  /**
   * Clears all active notifications.
   */
  clear(): void {
    this.notifications.set([]);
  }
}
