export interface ExternalGroupView {
  telegram_join_url: string | null;
  discord_join_url: string | null;
  telegram_ready: boolean;
  discord_ready: boolean;
}

export interface UpdateExternalGroupRequest {
  telegram_invite_url?: string | null;
  discord_invite_url?: string | null;
  discord_webhook_url?: string | null;
}

export interface TelegramBindCodeResponse {
  deep_link: string;
  expires_at: string;
}
