/** Lifecycle of a course channel. `READ_ONLY` closes the composer. */
export type ChatChannelStatus = 'OPEN' | 'READ_ONLY';

/** Access flag. `CLOSED` closes the composer the same way `READ_ONLY` does. */
export type ChatChannelAccess = 'OPEN' | 'CLOSED';

/**
 * Channel row from `GET /api/chat/channels`.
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

/** Body of `POST /api/chat/conversations`. `courseId` is the shared active course. */
export interface OpenConversationRequest {
  recipientId: string;
  courseId: string;
}

/** Room created by `POST /api/chat/conversations`. Either id field is the channel to open. */
export interface OpenConversationResponse {
  id?: string | null;
  channelId?: string | null;
}

/** Channel id returned when a direct conversation is created. */
export function openedChannelId(response: OpenConversationResponse): string | null {
  const id = response.channelId ?? response.id;
  if (typeof id !== 'string' || id.length === 0) {
    return null;
  }
  return id;
}

/**
 * Payload accepted by `POST /api/chat/messages`.
 * `blocked` is filled by the backend after moderation.
 */
export interface ChatMessageDto {
  roomId: string;
  authorId: string;
  body: string;
  blocked: boolean;
}

/** Client payload for sending a message. Moderation is decided by the backend. */
export interface SendChatMessageRequest {
  roomId: string;
  authorId: string;
  body: string;
}

/** Body of STOMP SEND `/app/channels/{channelId}/send`. */
export interface ChatStompSendPayload {
  clientMessageId: string;
  content: string;
  replyType: 'DIRECT';
  parentMessageId: null;
}

/**
 * Answer of `GET /api/chat/eligibility/{recipientId}`.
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

/** Rejection pushed on `/user/queue/errors`. `code` is the token after the status, e.g. `ROOM_CLOSED`. */
export interface ChatQueueError {
  status?: number;
  code?: string;
  detail?: string;
}

/** Chat frame from `/user/queue/messages`. Presence frames are not stored. */
export interface IncomingChatMessage {
  type?: 'MESSAGE';
  id?: string;
  clientMessageId?: string;
  channelId?: string;
  content?: string;
  body?: string;
  authorId?: string;
}
