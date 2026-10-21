/**
 * Notification categories supported by the platform catalog.
 */
export type NotificationCategory =
  'GRADES' | 'CHALLENGES' | 'ALERTS' | 'CHAT' | 'MARKET' | 'SYSTEM';

/**
 * All official notification categories.
 */
export const ALL_NOTIFICATION_CATEGORIES: readonly NotificationCategory[] = [
  'GRADES',
  'CHALLENGES',
  'ALERTS',
  'CHAT',
  'MARKET',
  'SYSTEM',
] as const;

/**
 * 1:1 Personal external notification account settings for the authenticated user.
 */
export interface UserExternalAccountView {
  readonly user_id: string;
  readonly telegram_linked: boolean;
  readonly telegram_chat_id_masked: string | null;
  readonly discord_linked: boolean;
  readonly discord_webhook_url_masked: string | null;
  readonly available_categories: readonly NotificationCategory[];
  readonly telegram_categories: readonly NotificationCategory[];
  readonly discord_categories: readonly NotificationCategory[];
  readonly linked_at: string | null;
  readonly updated_at: string | null;
}

/**
 * Personal bot bind code deep link returned by `POST /api/notifications/users/me/external-account/telegram/bind-code`.
 */
export interface TelegramBindCodeResponse {
  readonly deep_link: string;
  readonly expires_at: string;
}

/**
 * Request payload to update personal 1:1 notification preferences.
 */
export interface UpdatePersonalPreferencesRequest {
  readonly discord_webhook_url?: string | null;
  readonly telegram_categories?: readonly NotificationCategory[];
  readonly discord_categories?: readonly NotificationCategory[];
}
