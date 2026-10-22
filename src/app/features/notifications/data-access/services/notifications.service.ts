import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import type { Observable } from 'rxjs';

import {
  HttpGenericService,
  type RequestOptions,
} from '../../../../core/http/http-generic.service';
import { snakeToCamel, transformKeys } from '../../../../core/utils/case-converter.util';
import { AppealReviewState } from '../../../chat/data-access/appeal-review-state.service';
import {
  isNotificationStreamEvent,
  type ExecuteActionResponse,
  type NotificationCategoriesResponse,
  type NotificationCategorySummary,
  type NotificationStreamEvent,
  type NotificationStreamEventType,
  type UnreadCountResponse,
  type UserNotification,
  type UserNotificationsPage,
} from '../models/notification.model';
import { NotificationFeed } from '../notification-feed';
import { type NotificationFilters, toFilterParams } from '../notification-filters';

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

/** Notice types of the terms of service: `TERMS_VERSION_SCHEDULED`, `..._SCHEDULE_CANCELLED`, ... */
const TERMS_NOTICE_PREFIX = 'TERMS_VERSION_';
const NOTIFICATIONS_CHANNEL = 'notifications_channel';
/** Translation key of the history load error; components render it with the `t` pipe. */
const LOAD_ERROR_KEY = 'notifications.errors.load';
const OTHER_CATEGORY = 'OTHER';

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
 *
 * The history lives in {@link NotificationFeed}s: the bell uses the default one, and the
 * history page creates its own with {@link createFeed} so their filters stay independent.
 * Unread count, categories, reads and the live stream are shared and applied to every feed.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpGenericService);
  private readonly router = inject(Router);
  private readonly reviews = inject(AppealReviewState);
  private readonly createEventSource = inject(NOTIFICATION_EVENT_SOURCE_FACTORY);
  private readonly channel =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(NOTIFICATIONS_CHANNEL) : null;

  private readonly unreadCountState = signal(0);
  private readonly termsNoticesState = signal(0);
  private readonly streamOpensState = signal(0);
  private readonly isPanelOpenState = signal(false);
  private readonly categoriesState = signal<NotificationCategorySummary[]>([]);
  private readonly categoriesLoadedState = signal(false);
  private readonly feeds = new Set<NotificationFeed>();
  private readonly bellFeed = this.createFeed();
  private eventSource: EventSource | null = null;
  private streamSubscribersCount = 0;

  readonly unreadCount = this.unreadCountState.asReadonly();
  /**
   * Counts the terms notices the live stream delivered (a version scheduled, cancelled, published
   * or enforced). The terms dots read it to look again right away instead of waiting for a timer.
   */
  readonly termsNotices = this.termsNoticesState.asReadonly();
  /** Counts the times the live stream connected, the first one and every reconnection. */
  readonly streamOpens = this.streamOpensState.asReadonly();
  readonly notifications = this.bellFeed.items;
  readonly hasMore = this.bellFeed.hasMore;
  readonly currentPage = this.bellFeed.currentPage;
  readonly isLoading = this.bellFeed.isLoading;
  readonly loadError = this.bellFeed.loadError;
  readonly filters = this.bellFeed.filters;
  readonly isPanelOpen = this.isPanelOpenState.asReadonly();
  /** Categories the user has notifications in, in filter order, with their counters. */
  readonly categories = this.categoriesState.asReadonly();
  readonly categoriesLoaded = this.categoriesLoadedState.asReadonly();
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
   * Loads one page of the bell history with the bell's filters.
   * Page 0 replaces the list. Any later page is appended.
   */
  fetchNotifications(page: number, size: number): void {
    this.bellFeed.fetch(page, size);
  }

  /** Replaces the bell's filters and reloads its first page. */
  setFilters(filters: NotificationFilters, size: number): void {
    this.bellFeed.setFilters(filters, size);
  }

  /**
   * Creates an independent filtered view of the history that follows reads and live
   * arrivals. Call {@link releaseFeed} when its owner is destroyed.
   */
  createFeed(): NotificationFeed {
    const feed = new NotificationFeed({
      load: (page, size, filters): Observable<UserNotificationsPage> =>
        this.http.get<UserNotificationsPage>(
          NOTIFICATIONS_API,
          this.requestOptions({ page, size, ...toFilterParams(filters) }),
        ),
      hides: (notification): boolean => this.isBlockedChatNotification(notification),
      loadErrorMessage: LOAD_ERROR_KEY,
    });
    this.feeds.add(feed);
    return feed;
  }

  /** Stops keeping a feed in step. The bell's own feed is never released. */
  releaseFeed(feed: NotificationFeed): void {
    if (feed !== this.bellFeed) {
      this.feeds.delete(feed);
    }
  }

  /** Loads `GET /api/notifications/categories` for the category filter. */
  fetchCategories(): void {
    this.http
      .get<NotificationCategoriesResponse>(`${NOTIFICATIONS_API}/categories`, this.requestOptions())
      .subscribe({
        next: response => {
          this.categoriesState.set(
            [...(response.categories ?? [])].sort((a, b) => a.sortOrder - b.sortOrder),
          );
          this.categoriesLoadedState.set(true);
        },
        error: () => undefined,
      });
  }

  /** Marks one notification read in every feed, updates the counters, then tells other tabs. */
  markAsRead(id: string): void {
    const snapshots = this.snapshotFeeds();
    const snapshotCount = this.unreadCountState();
    const snapshotCategories = this.categoriesState();
    const target = this.applyReadEverywhere(id);
    if (target && !target.isRead) {
      this.unreadCountState.set(Math.max(0, snapshotCount - 1));
    }

    this.http
      .patch<unknown>(`${NOTIFICATIONS_API}/${id}/read`, {}, this.requestOptions())
      .subscribe({
        next: () => this.publish({ type: 'NOTIFICATION_READ', notificationId: id }),
        error: () => {
          this.restoreFeeds(snapshots);
          this.unreadCountState.set(snapshotCount);
          this.categoriesState.set(snapshotCategories);
        },
      });
  }

  /** Marks every notification read in every feed, then tells other tabs. */
  markAllAsRead(): void {
    const snapshots = this.snapshotFeeds();
    const snapshotCount = this.unreadCountState();
    const snapshotCategories = this.categoriesState();
    this.applyAllReadEverywhere();
    this.unreadCountState.set(0);

    this.http.post<unknown>(`${NOTIFICATIONS_API}/read-all`, {}, this.requestOptions()).subscribe({
      next: () => this.publish({ type: 'ALL_NOTIFICATIONS_READ' }),
      error: () => {
        this.restoreFeeds(snapshots);
        this.unreadCountState.set(snapshotCount);
        this.categoriesState.set(snapshotCategories);
      },
    });
  }

  /**
   * Executes a direct action on an actionable notification.
   */
  executeAction(notificationId: string): Observable<ExecuteActionResponse> {
    return this.http.post<ExecuteActionResponse>(
      `${NOTIFICATIONS_API}/${encodeURIComponent(notificationId)}/execute-action`,
      {},
      this.requestOptions(),
    );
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
      source.onopen = (): void => {
        this.streamOpensState.update(count => count + 1);
      };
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

  private applyStreamEvent(event: NotificationStreamEvent): void {
    this.unreadCountState.set(event.unreadCount);
    if (event.type === 'ALL_NOTIFICATIONS_READ') {
      this.applyAllReadEverywhere();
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
      const isNew = ![...this.feeds].some(feed => feed.holds(incoming.id));
      for (const feed of this.feeds) {
        feed.applyReceived(incoming);
      }
      if (isNew) {
        this.countReceivedInCategories(incoming);
        this.handleReceivedNotification(incoming);
      }
      return;
    }
    this.applyReadEverywhere(incoming.id);
  }

  private applyBroadcast(message: NotificationBroadcastMessage): void {
    if (message.type === 'ALL_NOTIFICATIONS_READ') {
      this.applyAllReadEverywhere();
      this.unreadCountState.set(0);
      return;
    }
    const target = this.applyReadEverywhere(message.notificationId);
    if (target && !target.isRead) {
      this.unreadCountState.update(count => Math.max(0, count - 1));
    }
  }

  /**
   * Marks the item read in every feed and, when it was unread, discounts it from its
   * category. Returns the item as it was before, from whichever feed held it.
   */
  private applyReadEverywhere(id: string): UserNotification | undefined {
    let target: UserNotification | undefined;
    for (const feed of this.feeds) {
      const previous = feed.applyRead(id);
      if (previous && (!target || !previous.isRead)) {
        target = previous;
      }
    }
    if (target && !target.isRead) {
      this.adjustCategory(target.category ?? OTHER_CATEGORY, { unread: -1, total: 0 });
    }
    return target;
  }

  private applyAllReadEverywhere(): void {
    for (const feed of this.feeds) {
      feed.applyAllRead();
    }
    this.categoriesState.update(categories =>
      categories.map(category => ({ ...category, unread: 0 })),
    );
  }

  /** A new arrival counts in its category; an unknown category means the list must reload. */
  private countReceivedInCategories(notification: UserNotification): void {
    if (!this.categoriesLoadedState()) {
      return;
    }
    const code = notification.category ?? OTHER_CATEGORY;
    if (this.categoriesState().some(category => category.code === code)) {
      this.adjustCategory(code, { unread: notification.isRead ? 0 : 1, total: 1 });
      return;
    }
    this.fetchCategories();
  }

  private adjustCategory(code: string, delta: { unread: number; total: number }): void {
    this.categoriesState.update(categories =>
      categories.map(category =>
        category.code === code
          ? {
              ...category,
              unread: Math.max(0, category.unread + delta.unread),
              total: Math.max(0, category.total + delta.total),
            }
          : category,
      ),
    );
  }

  private snapshotFeeds(): Map<NotificationFeed, UserNotification[]> {
    return new Map([...this.feeds].map(feed => [feed, feed.snapshot()]));
  }

  private restoreFeeds(snapshots: Map<NotificationFeed, UserNotification[]>): void {
    for (const [feed, items] of snapshots) {
      feed.restore(items);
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
    if (notification.notificationType?.startsWith(TERMS_NOTICE_PREFIX)) {
      this.termsNoticesState.update(count => count + 1);
    }
    this.applyAppealVerdict(notification);
    if (!this.isChatNotification(notification)) {
      return;
    }
    if (this.isActiveFocusedChat(notification)) {
      this.markAsRead(notification.id);
    }
  }

  /**
   * Passes the verdict of one appeal on to the message it was about. The title and the
   * body are free text, so the decision uses the fields the backend sets for it; without
   * them no message is touched.
   */
  private applyAppealVerdict(notification: UserNotification): void {
    const type = notification.notificationType?.trim().toUpperCase() ?? '';
    const verdict = notification.resolutionStatus;
    const messageId = notification.messageId;
    if (type !== 'APPEAL_RESOLUTION' || !messageId) return;
    if (verdict === 'ACCEPTED' || verdict === 'REJECTED') {
      this.reviews.resolve(messageId, verdict);
    }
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
