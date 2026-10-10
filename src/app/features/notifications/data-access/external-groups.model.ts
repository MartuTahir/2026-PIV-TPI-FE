export interface ExternalGroupView {
  telegramJoinUrl: string | null;
  discordJoinUrl: string | null;
  telegramReady: boolean;
  discordReady: boolean;
}

export interface UpdateExternalGroupRequest {
  telegramInviteUrl?: string | null;
  discordInviteUrl?: string | null;
  discordWebhookUrl?: string | null;
}

export interface TelegramBindCodeResponse {
  deepLink: string;
  expiresAt: string;
}
