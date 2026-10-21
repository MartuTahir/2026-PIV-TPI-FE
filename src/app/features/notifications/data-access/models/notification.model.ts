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
  deliveryStatus?: string | null;
  moderationStatus?: string | null;
  notificationType?: string | null;
  /** Category code from the admin catalog, `OTHER` when the type has none. */
  category?: string | null;
  /**
   * Set by the backend on an `APPEAL_RESOLUTION` notice: the appeal that was closed, its
   * verdict and the message it was about. Absent on any other notice.
   */
  appealId?: string | null;
  messageId?: string | null;
  resolutionStatus?: 'ACCEPTED' | 'REJECTED' | null;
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

/** One entry of `GET /api/notifications/categories`: a category the user has notifications in. */
export interface NotificationCategorySummary {
  /** Stable key; the label is translated from `notifications.categories.<code>`. */
  code: string;
  /** Spanish label sent by the backend, shown when the dictionary has no translation. */
  defaultLabel: string;
  sortOrder: number;
  total: number;
  unread: number;
}

/** Body of `GET /api/notifications/categories`. */
export interface NotificationCategoriesResponse {
  categories: NotificationCategorySummary[];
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
