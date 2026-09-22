import { computed, Injectable, signal } from '@angular/core';

import { isErrorApi } from './error-api.adapter';
import { AdminNotification, ErrorApi } from './error-api.model';

/**
 * Generates a unique identifier for notifications across runtime environments.
 */
function generateNotificationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `admin-notif-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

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
   * Computed signal projecting the currently active error notification, if any.
   */
  readonly activeError = computed(
    () => this.notifications().find(notification => notification.type === 'error') ?? null,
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

    this.notifications.update(current => [...current, notification]);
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

    this.notifications.update(current => [...current, notification]);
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

    this.notifications.update(current => [...current, notification]);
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

    this.notifications.update(current => [...current, notification]);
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
