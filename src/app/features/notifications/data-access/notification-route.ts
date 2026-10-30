import { tabForCategory } from './notification-filter-tabs';
import type { UserNotification } from './models/notification.model';

/**
 * Feature paths that a notification category navigates to when the backend did not supply
 * a {@link UserNotification.targetUrl}. Paths are relative to the organization prefix.
 *
 * ALERTS is intentionally absent: retention alerts carry a specific `targetUrl` when
 * actionable; without one there is no generic destination to send the user to.
 */
const CATEGORY_ROUTE: Readonly<Record<string, string>> = {
  GRADES: '/courses',
  CHALLENGES: '/challenges',
  CHAT: '/chat',
  MARKET: '/marketplace',
  SYSTEM: '/profile',
};

/**
 * Returns the feature path a notification should navigate to when it carries no `targetUrl`.
 * Uses the stored category (through the same tab mapping the filters use) so the fallback
 * stays consistent with how the bell and history page categorize the notice.
 * Returns `null` when no meaningful route can be derived.
 */
export function fallbackRouteForNotification(item: UserNotification): string | null {
  const tab = tabForCategory(item.category);
  return CATEGORY_ROUTE[tab] ?? null;
}
