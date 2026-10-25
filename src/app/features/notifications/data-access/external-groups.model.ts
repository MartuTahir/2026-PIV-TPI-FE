export type ExternalGroupStatus = 'ACTIVE' | 'CLOSED';

/** Public view of a course's Telegram/Discord groups. Secrets stay on the server. */
export interface ExternalGroupView {
  readonly telegramJoinUrl: string | null;
  readonly discordJoinUrl: string | null;
  readonly telegramReady: boolean;
  readonly discordReady: boolean;
  readonly telegramThreadId?: number | null;
  readonly discordThreadId?: string | null;
  readonly discordThreadName?: string | null;
  readonly discordGuildId?: string | null;
  readonly discordChannelId?: string | null;
  readonly discordBotReady?: boolean;
  readonly status: ExternalGroupStatus;
  readonly closedAt?: string | null;
  readonly closedBy?: string | null;
}

/** Professor edit. A null field is left unchanged on the server; a blank string clears it. */
export interface UpdateExternalGroupRequest {
  readonly telegramInviteUrl?: string | null;
  readonly telegramThreadId?: number | null;
  readonly discordInviteUrl?: string | null;
  readonly discordThreadId?: string | null;
  readonly discordThreadName?: string | null;
  readonly discordGuildId?: string | null;
  readonly discordChannelId?: string | null;
}

export interface TelegramBindCodeResponse {
  readonly deepLink: string;
  readonly expiresAt: string;
}

/** One-time Discord OAuth URL that adds the faculty bot to a server. */
export interface DiscordBotInviteResponse {
  readonly inviteUrl: string;
  readonly expiresAt: string;
}

/** Discord OAuth return after the professor invited the bot. */
export interface DiscordBotCallbackRequest {
  readonly state: string;
  readonly code: string;
  readonly guildId?: string | null;
}

export interface DiscordGuildChannelView {
  readonly id: string;
  readonly name: string;
  readonly type: number;
}

export interface DiscordGuildChannelsResponse {
  readonly channels: readonly DiscordGuildChannelView[];
}
