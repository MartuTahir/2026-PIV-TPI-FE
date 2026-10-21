export type ExternalGroupStatus = 'ACTIVE' | 'CLOSED';

export interface ExternalGroupView {
  readonly telegram_join_url: string | null;
  readonly discord_join_url: string | null;
  readonly telegram_ready: boolean;
  readonly discord_ready: boolean;
  readonly telegram_thread_id?: number | null;
  readonly discord_thread_id?: string | null;
  readonly discord_thread_name?: string | null;
  readonly status: ExternalGroupStatus;
  readonly closed_at?: string | null;
  readonly closed_by?: string | null;
}

export interface UpdateExternalGroupRequest {
  readonly telegram_invite_url?: string | null;
  readonly telegram_thread_id?: number | null;
  readonly discord_invite_url?: string | null;
  readonly discord_webhook_url?: string | null;
  readonly discord_thread_id?: string | null;
  readonly discord_thread_name?: string | null;
}

export interface TelegramBindCodeResponse {
  readonly deep_link: string;
  readonly expires_at: string;
}
