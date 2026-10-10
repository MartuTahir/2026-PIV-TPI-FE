/** Connection lifecycle states exposed to UI components. */
export type ConnectionStatus = 'CONNECTING' | 'CONNECTED' | 'DISCONNECTED';

/** One participant currently in a channel, as reported by the server. */
export interface PresenceParticipant {
  userId: string;
  displayName: string;
}

/** Presence state for a single channel. */
export interface ChannelPresence {
  /** False when Redis is in degraded mode — UI hides the indicator, not an error. */
  available: boolean;
  participants: PresenceParticipant[];
}

/** A parsed STOMP frame. */
export interface StompFrame {
  command: string;
  headers: Record<string, string>;
  body: string;
}

/** STOMP pub/sub envelope that the server delivers. */
export interface ChatFanoutEnvelope {
  schemaVersion: number;
  type: 'MESSAGE' | 'PRESENCE' | 'RECEIPT' | 'MODERATION';
  channelId: string;
  payload: unknown;
}

/** Presence payload inside a ChatFanoutEnvelope when type === 'PRESENCE'. */
export interface PresencePayload {
  participants: PresenceParticipant[];
}
