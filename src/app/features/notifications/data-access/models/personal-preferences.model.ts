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
  readonly userId: string;
  readonly telegramLinked: boolean;
  readonly telegramChatIdMasked: string | null;
  readonly discordLinked: boolean;
  readonly discordDmReachable?: boolean;
  readonly discord_dm_reachable?: boolean;
  readonly availableCategories: readonly NotificationCategory[];
  readonly telegramCategories: readonly NotificationCategory[];
  readonly discordCategories: readonly NotificationCategory[];
  readonly linkedAt: string | null;
  readonly updatedAt: string | null;
}

/**
 * Personal bot bind code deep link returned by Telegram bind-code.
 */
export interface TelegramBindCodeResponse {
  readonly deepLink: string;
  readonly expiresAt: string;
}

/**
 * One-time Discord OAuth URL that binds personal identify.
 */
export interface DiscordUserOAuthResponse {
  readonly authorizeUrl: string;
  readonly expiresAt: string;
}

/**
 * Discord OAuth return after the user authorized identify.
 */
export interface DiscordUserCallbackRequest {
  readonly state: string;
  readonly code: string;
}

/**
 * Request payload to update personal 1:1 notification preferences.
 */
export interface UpdatePersonalPreferencesRequest {
  readonly telegramCategories?: readonly NotificationCategory[];
  readonly discordCategories?: readonly NotificationCategory[];
}
