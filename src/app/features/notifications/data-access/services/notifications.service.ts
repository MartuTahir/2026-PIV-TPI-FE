import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { finalize } from 'rxjs';

import {
  HttpGenericService,
  type RequestOptions,
} from '../../../../core/http/http-generic.service';
import { ToastService } from '../../../../core/services/toast.service';
import { snakeToCamel, transformKeys } from '../../../../core/utils/case-converter.util';
import { chatNotificationTitle } from '../chat-bell-title';
import {
  isNotificationStreamEvent,
  type NotificationStreamEvent,
  type NotificationStreamEventType,
  type UnreadCountResponse,
  type UserNotification,
  type UserNotificationsPage,
} from '../models/notification.model';

/** Opens the notification SSE connection. Tests replace it. */
export type NotificationEventSourceFactory = (url: string, withCredentials: boolean) => EventSource;

export const NOTIFICATION_EVENT_SOURCE_FACTORY = new InjectionToken<NotificationEventSourceFactory>(
  'NOTIFICATION_EVENT_SOURCE_FACTORY',
  {
    providedIn: 'root',
    factory: (): NotificationEventSourceFactory => {
      return (url: string, withCredentials: boolean): EventSource =>
        new EventSource(url, { withCredentials });
    },
  },
);

const NOTIFICATIONS_API = '/api/notifications';
const NOTIFICATIONS_STREAM = '/api/notifications/stream';
const NOTIFICATIONS_CHANNEL = 'notifications_channel';

const STREAM_EVENT_TYPES: readonly NotificationStreamEventType[] = [
  'NOTIFICATION_RECEIVED',
  'NOTIFICATION_READ',
  'ALL_NOTIFICATIONS_READ',
];

type NotificationBroadcastMessage =
  { type: 'NOTIFICATION_READ'; notificationId: string } | { type: 'ALL_NOTIFICATIONS_READ' };

/**
 * Signal state and HTTP/SSE access for the in-app notification bell.
 * REST bodies stay camelCase in the app. The case converter writes snake_case on the wire.
 * SSE bypasses that interceptor, so the stream parser uses the same key transform.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpGenericService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly createEventSource = inject(NOTIFICATION_EVENT_SOURCE_FACTORY);
  private readonly channel =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(NOTIFICATIONS_CHANNEL) : null;

  private readonly unreadCountState = signal(0);
  private readonly notificationsState = signal<UserNotification[]>([]);
  private readonly hasMoreState = signal(false);
  private readonly currentPageState = signal(0);
  private readonly isLoadingState = signal(false);
  private readonly isPanelOpenState = signal(false);
  private readonly loadErrorState = signal<string | null>(null);
  private eventSource: EventSource | null = null;
  private streamSubscribersCount = 0;

  readonly unreadCount = this.unreadCountState.asReadonly();
  readonly notifications = this.notificationsState.asReadonly();
  readonly hasMore = this.hasMoreState.asReadonly();
  readonly currentPage = this.currentPageState.asReadonly();
  readonly isLoading = this.isLoadingState.asReadonly();
  readonly isPanelOpen = this.isPanelOpenState.asReadonly();
  readonly loadError = this.loadErrorState.asReadonly();
  readonly badgeLabel = computed(() => {
    const count = this.unreadCountState();
    return count > 99 ? '99+' : String(count);
  });

  constructor() {
    this.channel?.addEventListener('message', (event: MessageEvent<unknown>) => {
      if (this.isBroadcastMessage(event.data)) {
        this.applyBroadcast(event.data);
      }
    });
  }

  /** Loads `GET /api/notifications/unread-count` into {@link unreadCount}. */
  fetchUnreadCount(): void {
    this.http
      .get<UnreadCountResponse>(`${NOTIFICATIONS_API}/unread-count`, this.requestOptions())
      .subscribe({
        next: response => this.unreadCountState.set(response.count),
        error: () => undefined,
      });
  }

  /**
   * Loads one history page.
   * Page 0 replaces the list. Any later page is appended.
   */
  fetchNotifications(page: number, size: number): void {
    this.isLoadingState.set(true);
    this.loadErrorState.set(null);
    this.http
      .get<UserNotificationsPage>(NOTIFICATIONS_API, this.requestOptions({ page, size }))
      .pipe(finalize(() => this.isLoadingState.set(false)))
      .subscribe({
        next: response => this.applyPage(page, response),
        error: () => this.loadErrorState.set('No se pudieron cargar las notificaciones.'),
      });
  }

  /** Marks one notification read, updates local state, then tells other tabs. */
  markAsRead(id: string): void {
    const snapshotItems = this.notificationsState();
    const snapshotCount = this.unreadCountState();
    const target = snapshotItems.find(item => item.id === id);
    if (target && !target.isRead) {
      this.notificationsState.set(
        snapshotItems.map(item => (item.id === id ? { ...item, isRead: true } : item)),
      );
      this.unreadCountState.set(Math.max(0, snapshotCount - 1));
    }

    this.http
      .patch<unknown>(`${NOTIFICATIONS_API}/${id}/read`, {}, this.requestOptions())
      .subscribe({
        next: () => this.publish({ type: 'NOTIFICATION_READ', notificationId: id }),
        error: () => {
          this.notificationsState.set(snapshotItems);
          this.unreadCountState.set(snapshotCount);
        },
      });
  }

  /** Marks every notification read, updates local state, then tells other tabs. */
  markAllAsRead(): void {
    const snapshotItems = this.notificationsState();
    const snapshotCount = this.unreadCountState();
    this.notificationsState.set(snapshotItems.map(item => ({ ...item, isRead: true })));
    this.unreadCountState.set(0);

    this.http.post<unknown>(`${NOTIFICATIONS_API}/read-all`, {}, this.requestOptions()).subscribe({
      next: () => this.publish({ type: 'ALL_NOTIFICATIONS_READ' }),
      error: () => {
        this.notificationsState.set(snapshotItems);
        this.unreadCountState.set(snapshotCount);
      },
    });
  }

  /**
   * Subscribes to `GET /api/notifications/stream`.
   * The connection opens for the first subscriber and is reused by the rest.
   */
  connectStream(): EventSource {
    this.streamSubscribersCount += 1;
    if (this.streamSubscribersCount === 1 || !this.eventSource) {
      const source = this.createEventSource(NOTIFICATIONS_STREAM, true);
      this.eventSource = source;
      for (const type of STREAM_EVENT_TYPES) {
        source.addEventListener(type, (event: Event) => {
          this.consumeStreamData(readEventData(event));
        });
      }
      source.onmessage = (event: MessageEvent<string>): void => {
        this.consumeStreamData(event.data);
      };
    }
    const active = this.eventSource;
    if (!active) {
      throw new Error('Notification stream failed to open');
    }
    return active;
  }

  /**
   * Releases one stream subscriber.
   * The connection closes only after the last subscriber leaves.
   */
  disconnectStream(): void {
    this.streamSubscribersCount = Math.max(0, this.streamSubscribersCount - 1);
    if (this.streamSubscribersCount === 0) {
      this.eventSource?.close();
      this.eventSource = null;
    }
  }

  openPanel(): void {
    this.isPanelOpenState.set(true);
  }

  closePanel(): void {
    this.isPanelOpenState.set(false);
  }

  private applyPage(requestedPage: number, response: UserNotificationsPage): void {
    const items = response.items.filter(item => !this.isBlockedChatNotification(item));
    this.currentPageState.set(response.page);
    this.hasMoreState.set(response.hasNext);
    if (requestedPage === 0) {
      this.notificationsState.set(items);
      return;
    }
    this.notificationsState.update(current => [...current, ...items]);
  }

  private applyStreamEvent(event: NotificationStreamEvent): void {
    this.unreadCountState.set(event.unreadCount);
    if (event.type === 'ALL_NOTIFICATIONS_READ') {
      this.notificationsState.update(items => items.map(item => ({ ...item, isRead: true })));
      return;
    }
    if (!event.notification) {
      return;
    }
    const incoming = event.notification;
    if (this.isBlockedChatNotification(incoming)) {
      return;
    }
    if (event.type === 'NOTIFICATION_RECEIVED') {
      const alreadyExists = this.notificationsState().some(item => item.id === incoming.id);
      this.notificationsState.update(items => (alreadyExists ? items : [incoming, ...items]));
      if (!alreadyExists) {
        this.handleReceivedNotification(incoming);
      }
      return;
    }
    this.notificationsState.update(items =>
      items.map(item => (item.id === incoming.id ? { ...item, isRead: true } : item)),
    );
  }

  private applyBroadcast(message: NotificationBroadcastMessage): void {
    if (message.type === 'ALL_NOTIFICATIONS_READ') {
      this.notificationsState.update(items => items.map(item => ({ ...item, isRead: true })));
      this.unreadCountState.set(0);
      return;
    }
    const target = this.notificationsState().find(item => item.id === message.notificationId);
    this.notificationsState.update(items =>
      items.map(item => (item.id === message.notificationId ? { ...item, isRead: true } : item)),
    );
    if (target && !target.isRead) {
      this.unreadCountState.update(count => Math.max(0, count - 1));
    }
  }

  private consumeStreamData(raw: string): void {
    const trimmed = raw.trim();
    if (trimmed.length === 0 || trimmed.startsWith(':')) {
      return;
    }
    try {
      const parsed: unknown = transformKeys(JSON.parse(trimmed), snakeToCamel);
      if (!isNotificationStreamEvent(parsed)) {
        return;
      }
      this.applyStreamEvent(parsed);
    } catch {
      return;
    }
  }

  private handleReceivedNotification(notification: UserNotification): void {
    if (!this.isChatNotification(notification)) {
      return;
    }
    if (this.isActiveFocusedChat(notification)) {
      this.markAsRead(notification.id);
      return;
    }
    this.toast.info(chatNotificationTitle(notification.title, null), notification.body);
  }

  private isChatNotification(notification: UserNotification): boolean {
    return this.normalizeUrl(notification.targetUrl).startsWith('/chat/');
  }

  private isBlockedChatNotification(notification: UserNotification): boolean {
    if (!this.isChatNotification(notification)) {
      return false;
    }
    return [
      notification.deliveryStatus,
      notification.moderationStatus,
      notification.notificationType,
    ]
      .filter((value): value is string => typeof value === 'string')
      .some(value => value.trim().toUpperCase().includes('BLOCKED'));
  }

  private isActiveFocusedChat(notification: UserNotification): boolean {
    return (
      document.hasFocus() &&
      this.normalizeUrl(this.router.url) === this.normalizeUrl(notification.targetUrl)
    );
  }

  private normalizeUrl(url: string | null): string {
    return (url ?? '').split(/[?#]/, 1)[0];
  }

  private publish(message: NotificationBroadcastMessage): void {
    this.channel?.postMessage(message);
  }

  private requestOptions(params?: RequestOptions['params']): RequestOptions {
    return params ? { params } : {};
  }

  private isBroadcastMessage(value: unknown): value is NotificationBroadcastMessage {
    if (typeof value !== 'object' || value === null) {
      return false;
    }
    const candidate = value as { type?: unknown; notificationId?: unknown };
    if (candidate.type === 'ALL_NOTIFICATIONS_READ') {
      return true;
    }
    return candidate.type === 'NOTIFICATION_READ' && typeof candidate.notificationId === 'string';
  }
}

function readEventData(event: Event): string {
  if (!('data' in event)) {
    return '';
  }
  return String((event as MessageEvent<string>).data);
}
