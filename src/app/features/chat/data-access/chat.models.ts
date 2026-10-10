/** Lifecycle of a course channel. `READ_ONLY` closes the composer. */
export type ChatChannelStatus = 'OPEN' | 'READ_ONLY';

/** Access flag. `CLOSED` closes the composer the same way `READ_ONLY` does. */
export type ChatChannelAccess = 'OPEN' | 'CLOSED';

/**
 * Channel row from `GET /api/notifications/chat/channels`.
 * Spring sends `ACTIVE` for an open room and `READ_ONLY` for a closed one.
 */
export interface ChatChannelDto {
  id: string;
  name: string;
  status?: 'ACTIVE' | 'READ_ONLY';
  access?: ChatChannelAccess;
}

/**
 * Room the screens render. `ACTIVE` is already mapped to `OPEN`.
 */
export interface ChatRoom {
  id: string;
  name: string;
  status?: ChatChannelStatus;
  access?: ChatChannelAccess;
}

function mapChannelStatus(status: ChatChannelDto['status']): ChatChannelStatus | undefined {
  if (status === 'READ_ONLY') {
    return 'READ_ONLY';
  }
  if (status === 'ACTIVE') {
    return 'OPEN';
  }
  return undefined;
}

/** Maps a Spring channel onto the screen model. `ACTIVE` opens the composer. */
export function toChatRoom(channel: ChatChannelDto): ChatRoom {
  return {
    id: channel.id,
    name: channel.name,
    status: mapChannelStatus(channel.status),
    access: channel.access,
  };
}

/** Student pair sent to `POST /api/notifications/chat/conversations`. Support chats are a different body. */
export interface OpenConversationRequest {
  actor: { id: string; role: 'STUDENT' };
  peer: { id: string; role: 'STUDENT' };
  course: {
    id: string;
    phase: 'ACTIVE';
    student_ids: string[];
    teacher_ids: [];
  };
}

/** Room id returned by `POST /api/notifications/chat/conversations`. */
export interface OpenConversationResponse {
  id?: string | null;
  channel_id?: string | null;
}

/** Channel id returned when a direct conversation is created. */
export function openedChannelId(response: OpenConversationResponse): string | null {
  const id = response.channel_id ?? response.id;
  if (typeof id !== 'string' || id.length === 0) {
    return null;
  }
  return id;
}

/** How a reply is marked. Absent on a new message: the backend treats that as DIRECT. */
export type ChatReplyType = 'THREAD_REPLY' | 'QUOTE';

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
  /** Message text. The room screen sends `ChatStompSendPayload` instead. */
  readonly content: string;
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

/**
 * Body of STOMP SEND `/app/channels/{channelId}/send`
 * and of `POST /api/notifications/chat/channels/{channelId}/messages`.
 * `parent_message_id` and `reply_type` are sent only when this message replies to another.
 */
export interface ChatStompSendPayload {
  content: string;
  client_message_id: string;
  parent_message_id?: string;
  reply_type?: ChatReplyType;
}

/** Message stored by `POST /api/notifications/chat/channels/{channelId}/messages`. */
export interface ChatChannelMessage {
  id: string;
  channel_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  parent_message_id: string | null;
  reply_type: ChatReplyType | 'DIRECT' | null;
}

/** What that POST means. 202 does not include a delivered message. */
export type ChannelMessagePostResult =
  | { outcome: 'created'; message: ChatChannelMessage }
  | { outcome: 'existing'; message: ChatChannelMessage }
  | { outcome: 'pending' };

/**
 * Answer of `GET /api/notifications/chat/eligibility/{recipientId}`.
 * Both casings are accepted: this call skips case conversion, so Spring may
 * send `shared_active_course_id` while a converted payload uses camelCase.
 */
export interface EligibilityResponse {
  eligible: boolean;
  shared_active_course_id?: string | null;
  sharedActiveCourseId?: string | null;
}

/** Course id from either wire casing. Empty strings count as missing. */
export function sharedActiveCourseId(response: EligibilityResponse): string | null {
  const id = response.sharedActiveCourseId ?? response.shared_active_course_id;
  if (typeof id !== 'string' || id.length === 0) {
    return null;
  }
  return id;
}

/** Live channel transition pushed on `/user/queue/channel-status`. */
export interface ChatChannelStatusEvent {
  channelId?: string;
  status?: ChatChannelStatus;
  access?: ChatChannelAccess;
}

/**
 * Rejection from `/user/queue/errors` or a STOMP ERROR frame.
 * `retryAfterSeconds` is the third token of `429 RATE_LIMITED {seconds}`.
 */
export interface ChatQueueError {
  status?: number;
  code?: string;
  detail?: string;
  retryAfterSeconds?: number;
}

/** Live message from `/topic/channels/{channelId}` or `/user/queue/messages`. */
export interface IncomingChatMessage {
  messageId: string;
  channelId?: string;
  authorId?: string;
  body: string;
}

/** One stored line from `GET /api/notifications/chat/channels/{channelId}/messages`. */
export interface ChannelMessage {
  readonly id: string;
  readonly authorId: string;
  readonly authorRole: string;
  readonly content: string;
  readonly createdAt: string;
}

/** Newest-first page of a channel the caller belongs to. */
export interface ChannelMessagePage {
  readonly messages: readonly ChannelMessage[];
  readonly nextCursor: string | null;
}

/** Live line pushed to `/topic/channels/{channelId}`. */
export interface ChatLiveMessage {
  readonly messageId: string;
  readonly channelId: string;
  readonly authorId: string;
  readonly body: string;
  readonly createdAt: string;
}
