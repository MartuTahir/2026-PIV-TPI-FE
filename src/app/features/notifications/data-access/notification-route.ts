import type { UserNotification } from './models/notification.model';

/**
 * Feature routes keyed by every known category code (English + Spanish aliases).
 * An unknown or null category returns null — no navigation.
 *
 * ALERTS is intentionally absent: retention alerts carry a specific `targetUrl` when
 * actionable; without one there is no generic destination to send the user to.
 */
const CATEGORY_ROUTE: Readonly<Record<string, string>> = {
  // Core codes
  GRADES: '/courses',
  COURSES: '/courses',
  CHALLENGES: '/challenges',
  CHAT: '/chat',
  MARKET: '/marketplace',
  SYSTEM: '/profile',
  ACCOUNT: '/profile',
  OTHER: '/profile',
  // Spanish / legacy aliases the backend may store
  NOTAS: '/courses',
  DESAFIOS: '/challenges',
  MENSAJES: '/chat',
  MESSAGES: '/chat',
  SUBASTAS: '/marketplace',
  AUCTIONS: '/marketplace',
  SISTEMA: '/profile',
};

/**
 * Returns the feature path a notification should navigate to when it carries no `targetUrl`.
 * Returns `null` when the category is absent or unknown — the caller should treat this as no-op.
 */
export function fallbackRouteForNotification(item: UserNotification): string | null {
  if (!item.category) return null;
  return CATEGORY_ROUTE[item.category.toUpperCase().trim()] ?? null;
}
