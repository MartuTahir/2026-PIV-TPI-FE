/**
 * @fileoverview Domain and wire models for the Chat feature.
 * Conforms to HU 4/4 specifications ("Aviso neutro en emisor ante mensaje bloqueado"),
 * RF-CHT-12 opacity guidelines, and STOMP messaging contracts.
 */

/**
 * Chat room representation returned by `GET /api/notifications/chat/rooms` (tpi-notifications chat module).
 * Native wire format is camelCase.
 */
export interface ChatRoom {
  /** Unique identifier of the chat room / channel. */
  readonly id: string;
  /** Human-readable display name of the room. */
  readonly name: string;
}

/**
 * Legacy HTTP payload returned by `POST /api/notifications/chat/messages`.
 * Kept for backward compatibility with existing REST endpoints.
 */
export interface ChatMessageDto {
  /** Channel/room identifier. */
  readonly roomId: string;
  /** UUID of the author who created the message. */
  readonly authorId: string;
  /** Text content of the message. */
  readonly body: string;
  /** Immediate moderation flag evaluated by the backend. */
  readonly blocked: boolean;
}

/** Lifecycle status for a blocked-message appeal. */
export type ChatAppealStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

/** Request payload for `POST /api/notifications/chat/messages/{messageId}/appeals`. */
export interface ChatAppealSubmissionRequest {
  readonly appealReason: string;
}

/** Response returned after a blocked-message appeal is created. */
export interface ChatAppealSubmissionResponse {
  readonly appealId: string;
  readonly messageId: string;
  readonly status: ChatAppealStatus;
  readonly createdAt: string;
}

/**
 * Client payload for sending a message via HTTP REST command.
 */
export interface SendChatMessageRequest {
  /** Target channel or room UUID. */
  readonly roomId: string;
  /** Author user UUID. */
  readonly authorId: string;
  /** Plain text message body. */
  readonly body: string;
}

/**
 * Wire DTO sent by Spring STOMP backend to the private user feedback destination:
 * `/user/queue/chat-feedback`.
 *
 * Wire format is strictly snake_case due to global Jackson serialization
 * (specified in `GUIA_FRONTEND_HU4_4.md` and `CONTRATO-MODERACION-LLM-CHAT.md`).
 */
export interface MessageBlockedFeedbackDto {
  /** Backend-generated message UUID (persisted as BLOCKED). */
  readonly message_id: string;
  /** Target channel/room UUID where the message was originally sent. */
  readonly channel_id?: string;
  /**
   * Client-generated correlation UUIDv4 sent during STOMP publication.
   * Used by the frontend state manager to match the provisional local bubble.
   */
  readonly client_message_id?: string;
  /** Fixed delivery status string indicating moderation rejection. */
  readonly delivery_status: 'BLOCKED';
  /**
   * Opaque, neutral explanatory copy provided by backend to display in the UI.
   * Example: "Tu mensaje no pudo ser entregado por las políticas de convivencia."
   */
  readonly display_message: string;
  /** ISO-8601 server timestamp when the block verdict was recorded. */
  readonly timestamp: string;
}

/**
 * Normalized domain representation of the blocked feedback event.
 * Mapped to camelCase for clean architecture usage across application layers.
 */
export interface MessageBlockedFeedback {
  /** Backend message UUID. */
  readonly messageId: string;
  /** Channel UUID if present. */
  readonly channelId?: string;
  /** Client correlation identifier matching the local optimistic message. */
  readonly clientMessageId?: string;
  /** Status indicating delivery outcome. */
  readonly deliveryStatus: 'BLOCKED';
  /** Neutral display text without moderation internals. */
  readonly displayMessage: string;
  /** Server timestamp as ISO string. */
  readonly timestamp: string;
}

/**
 * Finite delivery state of a local chat message.
 *
 * - `SENDING`: Optimistic state while in flight over the wire.
 * - `DELIVERED`: Acknowledged or broadcasted to the channel.
 * - `BLOCKED`: Rejected by backend moderation rules (HU 4/4 / RF-CHT-12).
 * - `FAILED`: Network or transport failure unrelated to moderation.
 */
export type LocalMessageDeliveryStatus = 'SENDING' | 'DELIVERED' | 'BLOCKED' | 'FAILED';

/**
 * Rich local chat message entity stored in the channel state manager.
 * Models full delivery lifecycle, correlation tracking, and opacity compliance.
 */
export interface LocalChatMessage {
  /** Primary identifier (either clientMessageId or server messageId). */
  readonly id: string;
  /** Unique client correlation UUIDv4 assigned at creation. */
  readonly clientMessageId: string;
  /** Channel or room identifier where this message belongs. */
  readonly channelId: string;
  /** Author identifier of the message sender. */
  readonly authorId: string;
  /** Original plain-text message body. */
  readonly text: string;
  /** Finite delivery status in the client session. */
  readonly status: LocalMessageDeliveryStatus;
  /** Bubble orientation: 'me' for current user, 'them' for incoming messages. */
  readonly from: 'me' | 'them';
  /** ISO timestamp when the message was initiated on the client. */
  readonly createdAt: string;
  /**
   * Neutral feedback text provided when `status === 'BLOCKED'`.
   * Must never contain rule names, scores, severity, or internal triggers.
   */
  readonly displayMessage?: string;
  /** Server timestamp when the block event was registered. */
  readonly blockedAt?: string;
  /** Error detail if network transport failed. */
  readonly errorMessage?: string;
}

/**
 * Payload sent to STOMP destination `/app/channel/{channelId}/messages`.
 * Includes dual-cased correlation identifiers to ensure interoperability.
 */
export interface SendStompChatMessagePayload {
  /** Correlation UUID generated by the frontend. */
  readonly clientMessageId: string;
  /** Snake_case alias for Spring Jackson mapping compatibility. */
  readonly client_message_id: string;
  /** Channel or room identifier. */
  readonly channelId: string;
  /** Author UUID. */
  readonly authorId: string;
  /** Message text content. */
  readonly body: string;
}

/**
 * STOMP 1.2 Protocol Commands.
 */
export type StompCommand =
  | 'CONNECT'
  | 'CONNECTED'
  | 'SUBSCRIBE'
  | 'UNSUBSCRIBE'
  | 'SEND'
  | 'MESSAGE'
  | 'RECEIPT'
  | 'ERROR'
  | 'DISCONNECT';

/**
 * STOMP Frame Header dictionary.
 */
export type StompHeaders = Record<string, string>;

/**
 * Parsed STOMP protocol frame.
 */
export interface StompFrame {
  /** STOMP command verb. */
  readonly command: StompCommand;
  /** Key-value header pairs. */
  readonly headers: StompHeaders;
  /** Raw text body of the frame. */
  readonly body: string;
}

/**
 * Active STOMP connection states for reactive UI feedback.
 */
export type StompConnectionStatus =
  'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'ERROR';

/**
 * Active subscription handle returned by the STOMP client.
 */
export interface StompSubscriptionHandle {
  /** Internal unique subscription identifier. */
  readonly id: string;
  /** STOMP destination string. */
  readonly destination: string;
  /** Method to unsubscribe and release listeners. */
  readonly unsubscribe: () => void;
}
