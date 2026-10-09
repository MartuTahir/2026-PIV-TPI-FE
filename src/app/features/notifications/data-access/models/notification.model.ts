/** Unread counter returned by `GET /api/notifications/unread-count`. */
export interface UnreadCountResponse {
  count: number;
}

/** One in-app notification addressed to the signed-in user. */
export interface UserNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
  targetUrl: string | null;
  notificationType?: string | null;
  tradeItemId?: string | null;
  auctionEndsAt?: string | null;
  courseId?: string | null;
  coinCost?: number | null;
}

/** One page of the notification history. */
export interface UserNotificationsPage {
  items: UserNotification[];
  page: number;
  size: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
}

/** Live events pushed by `GET /api/notifications/stream`. */
export type NotificationStreamEventType =
  'NOTIFICATION_RECEIVED' | 'NOTIFICATION_READ' | 'ALL_NOTIFICATIONS_READ';

/** Payload of one server-sent notification event. */
export interface NotificationStreamEvent {
  type: NotificationStreamEventType;
  occurredAt: string;
  unreadCount: number;
  notification: UserNotification | null;
}

const STREAM_EVENT_TYPES: readonly NotificationStreamEventType[] = [
  'NOTIFICATION_RECEIVED',
  'NOTIFICATION_READ',
  'ALL_NOTIFICATIONS_READ',
];

/** Narrows an unknown SSE payload to {@link NotificationStreamEvent}. */
export function isNotificationStreamEvent(value: unknown): value is NotificationStreamEvent {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as { type?: unknown; occurredAt?: unknown; unreadCount?: unknown };
  return (
    STREAM_EVENT_TYPES.includes(candidate.type as NotificationStreamEventType) &&
    typeof candidate.occurredAt === 'string' &&
    typeof candidate.unreadCount === 'number'
  );
}
