import type { UserNotification } from './models/notification.model';

/**
 * Filters of the notification history, as the user picked them.
 * `from` and `to` are inclusive days in `yyyy-MM-dd`; `q` is the raw search box text.
 */
export interface NotificationFilters {
  readonly categories: readonly string[];
  readonly unreadOnly: boolean;
  readonly from: string | null;
  readonly to: string | null;
  readonly q: string;
}

/** No filter applied: the whole history. */
export const EMPTY_NOTIFICATION_FILTERS: NotificationFilters = {
  categories: [],
  unreadOnly: false,
  from: null,
  to: null,
  q: '',
};

type FilterParams = Record<string, string | boolean | readonly string[]>;

/** Whether any filter narrows the history. */
export function hasActiveFilters(filters: NotificationFilters): boolean {
  return (
    filters.categories.length > 0 ||
    filters.unreadOnly ||
    filters.from !== null ||
    filters.to !== null ||
    filters.q.trim().length > 0
  );
}

/**
 * Query parameters for `GET /api/notifications`. Only the filters in use are sent;
 * `categories` goes as a repeated parameter, which the backend accepts.
 */
export function toFilterParams(filters: NotificationFilters): FilterParams {
  const params: FilterParams = {};
  if (filters.categories.length > 0) {
    params['categories'] = filters.categories;
  }
  if (filters.unreadOnly) {
    params['unreadOnly'] = true;
  }
  if (filters.from) {
    params['from'] = filters.from;
  }
  if (filters.to) {
    params['to'] = filters.to;
  }
  const q = filters.q.trim();
  if (q.length > 0) {
    params['q'] = q;
  }
  return params;
}

/**
 * Whether a notification that just arrived live belongs in a list showing `filters`.
 * Search text and dates are resolved by the backend (accents, relative dates), so a list
 * filtered by them does not take live items; it shows them on its next load.
 */
export function acceptsLiveNotification(
  filters: NotificationFilters,
  notification: UserNotification,
): boolean {
  if (filters.q.trim().length > 0 || filters.from !== null || filters.to !== null) {
    return false;
  }
  if (filters.categories.length === 0) {
    return true;
  }
  return filters.categories.includes(notification.category ?? 'OTHER');
}

/** Two filter sets select the same history. */
export function sameFilters(a: NotificationFilters, b: NotificationFilters): boolean {
  return (
    a.unreadOnly === b.unreadOnly &&
    a.from === b.from &&
    a.to === b.to &&
    a.q.trim() === b.q.trim() &&
    a.categories.length === b.categories.length &&
    a.categories.every(code => b.categories.includes(code))
  );
}
