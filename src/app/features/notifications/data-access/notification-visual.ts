import type { GenericIconName } from '@2026-p4-fe/ui';

/**
 * Colour family of a notification icon tile. Each one maps to a kit token in the
 * `app-notification-icon` stylesheet, so the tiles follow the light and dark themes.
 */
export type NotificationTone = 'success' | 'info' | 'accent' | 'warning' | 'danger' | 'neutral';

/** Icon and colour that identify a notification category at a glance. */
export interface NotificationVisual {
  readonly icon: GenericIconName;
  readonly tone: NotificationTone;
}

const CATEGORY_VISUALS: Readonly<Record<string, NotificationVisual>> = {
  GRADES: { icon: 'check', tone: 'success' },
  NOTAS: { icon: 'check', tone: 'success' },
  CHALLENGES: { icon: 'swords', tone: 'accent' },
  DESAFIOS: { icon: 'swords', tone: 'accent' },
  COURSES: { icon: 'book', tone: 'info' },
  CHAT: { icon: 'chat', tone: 'info' },
  MENSAJES: { icon: 'chat', tone: 'info' },
  MESSAGES: { icon: 'chat', tone: 'info' },
  MARKET: { icon: 'coin', tone: 'warning' },
  SUBASTAS: { icon: 'coin', tone: 'warning' },
  AUCTIONS: { icon: 'coin', tone: 'warning' },
  COMMUNITY: { icon: 'users', tone: 'info' },
  COMUNIDAD: { icon: 'users', tone: 'info' },
<<<<<<< HEAD
=======
  BIENESTAR: { icon: 'heart', tone: 'success' },
  WELLBEING: { icon: 'heart', tone: 'success' },
>>>>>>> origin/develop
  ACCOUNT: { icon: 'user', tone: 'neutral' },
  ALERTS: { icon: 'alert', tone: 'danger' },
  SYSTEM: { icon: 'alert', tone: 'warning' },
  SISTEMA: { icon: 'alert', tone: 'warning' },
};

const FALLBACK_VISUAL: NotificationVisual = { icon: 'bell', tone: 'neutral' };

/**
 * Icon and tone of a category code. Categories an admin creates at runtime, and notices
 * without a category, fall back to the bell.
 */
export function notificationVisual(category: string | null | undefined): NotificationVisual {
  const key = (category ?? '').toUpperCase().trim();
  return CATEGORY_VISUALS[key] ?? FALLBACK_VISUAL;
}
