import { computed, Injectable, signal } from '@angular/core';

import { redactTechnicalIds } from '../../../utils/redact-technical-ids.util';
import { isErrorApi } from './error-api.adapter';
import { AdminNotification, ErrorApi } from './error-api.model';

let fallbackIdCounter = 0;

/** Shown when a message was nothing but a technical id. */
const DEFAULT_MESSAGE = 'Ocurrió un error inesperado.';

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
 * Two notifications are the same when the user would read them as the same message.
 */
function isSameNotification(a: AdminNotification, b: AdminNotification): boolean {
  return (
    a.type === b.type && a.status === b.status && a.title === b.title && a.message === b.message
  );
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
   * A notification identical to one already queued replaces it and moves to the most recent position,
   * so a repeating error never evicts a distinct one the user has not seen yet.
   */
  showError(error: ErrorApi | string, title?: string): void {
    const isErrorObject = isErrorApi(error);

    const notification: AdminNotification = {
      id: generateNotificationId(),
      type: 'error',
      title: title ?? (isErrorObject ? error.error : 'Error'),
      // The text may come from the backend, which writes it for developers: no id reaches the user.
      message: redactTechnicalIds(isErrorObject ? error.message : error, DEFAULT_MESSAGE),
      status: isErrorObject ? error.status : undefined,
      timestamp: isErrorObject ? error.timestamp : new Date().toISOString(),
    };

    this.notifications.update(current =>
      [
        ...current.filter(existing => !isSameNotification(existing, notification)),
        notification,
      ].slice(-MAX_NOTIFICATIONS),
    );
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
