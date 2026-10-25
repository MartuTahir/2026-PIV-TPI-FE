/**
 * @fileoverview Domain and wire models for the Chat feature.
 * Conforms to HU 4/4 specifications ("Aviso neutro en emisor ante mensaje bloqueado"),
 * RF-CHT-12 opacity guidelines, and STOMP messaging contracts.
 */

import { AgentCitation, AgentUnavailableReason } from '../../../shared/agent/agent.models';

/** Maximum character length allowed for a chat message payload. */
export const CHAT_MESSAGE_MAX_LENGTH = 2000;

/**
 * Channel returned by `GET /api/notifications/chat/channels`.
 * The HTTP interceptor turns the snake_case wire into these camelCase fields.
 */
export interface ChatRoom {
  /** Unique identifier of the chat room / channel. */
  readonly id: string;
  /** Human-readable display name of the room. */
  readonly name: string;
}

/**
 * Room kinds stored by the notifications chat API. `DIRECT` is the global 1:1 chat and
 * `FRIEND_GROUP` a group the students made themselves, bound to no course (HU-06).
 */
export type ConversationKind =
  | 'STUDENT_PAIR'
  | 'STUDENT_TEACHER'
  | 'STAFF'
  | 'ADMIN_DIRECT'
  | 'GROUP'
  | 'DIRECT'
  | 'FRIEND_GROUP';

/** Folder of a message request: INBOX when the two share an active course, SPAM otherwise. */
export type MessageRequestFolder = 'INBOX' | 'SPAM';

/**
 * A message request waiting for the signed-in person: "{Nombre} quiere enviarte un mensaje"
 * (`GET /api/notifications/chat/requests`). A request from somebody who shares no active course
 * lands in SPAM.
 */
export interface MessageRequest {
  readonly requestId: string;
  readonly channelId: string;
  readonly requesterId: string;
  /** Display name of the requester; null when Users cannot name them. */
  readonly requesterName: string | null;
  readonly requesterRole: string | null;
  /** First message of the request, shown before accepting it. */
  readonly preview: string | null;
  readonly requestedAt: string;
  readonly folder: MessageRequestFolder;
  readonly sharedCourses: readonly { readonly courseId: string; readonly name: string }[];
}

/** One page of message requests and how many there are in all. */
export interface MessageRequestPage {
  readonly content: readonly MessageRequest[];
  readonly totalElements: number;
}

/**
 * Body of `POST /api/notifications/chat/requests`.
 * Opens a request for someone the caller has not written to yet. The room stays closed
 * until that person accepts.
 */
export interface CreateMessageRequest {
  readonly peerId: string;
  readonly courseId: string | null;
  /** Optional first line shown before the other person accepts. */
  readonly preview: string | null;
}

/** Answer to accepting a message request: the room both people may now write in. */
export interface MessageRequestOutcome {
  readonly requestId: string;
  readonly channelId: string;
}

/** Most characters a friend group name may have. */
export const FRIEND_GROUP_TITLE_MAX_LENGTH = 120;

/**
 * Most people a friend group may hold, the creator and the pending invitations included. The
 * backend refuses more.
 */
export const FRIEND_GROUP_MAX_MEMBERS = 50;

/** One person a broadcast reaches, in the course room that person shares with the sender. */
export interface BroadcastRecipient {
  readonly userId: string;
  readonly courseId: string;
}

/**
 * Body of `POST /api/notifications/chat/broadcasts`.
 * Sends the same private text to each recipient and stores it in the history.
 */
export interface CreateBroadcastRequest {
  readonly name: string;
  readonly body: string;
  readonly recipients: readonly BroadcastRecipient[];
}

/** Body of `POST /api/notifications/chat/groups`: a name and the people to invite (HU-06). */
export interface CreateFriendGroupRequest {
  /** Name of the group; blank stores "Grupo". */
  readonly title: string;
  /** People to invite besides the caller; at least one. */
  readonly memberIds: readonly string[];
}

/**
 * An invitation to a friend group waiting for the signed-in person
 * (`GET /api/notifications/chat/groups/invitations`, HU-06 T03).
 */
export interface GroupInvitation {
  readonly invitationId: string;
  readonly channelId: string;
  readonly groupTitle: string;
  readonly inviterId: string;
  /** Display name of the inviter; null when Users cannot name them. */
  readonly inviterName: string | null;
  readonly invitedAt: string;
}

/** Room kinds where a block applies (HU-13): the backend refuses sends there in both ways. */
export const BLOCKABLE_KINDS: readonly ConversationKind[] = ['STUDENT_PAIR', 'DIRECT'];

/** A block the signed-in person placed (`GET /api/notifications/chat/blocks`, HU-13). */
export interface ChatUserBlock {
  readonly blockedUserId: string;
  readonly createdAt: string;
  readonly active: boolean;
}

/**
 * Who stopped a 1:1 chat, if anyone (HU-13). A block cuts the chat both ways: `BY_ME` when the
 * viewer blocked the other person, `BY_PEER` when a send was refused because the other person
 * blocked the viewer.
 */
export type ChatBlockState = 'NONE' | 'BY_ME' | 'BY_PEER';

/** Who may read or write a room. */
export type RoomAccess = 'OPEN' | 'CLOSED' | 'HIDDEN';

/**
 * Role the chat service accepts on directory and open.
 * The wire values match `X-User-Roles`: PROFESSOR, STUDENT, ADMIN, GESTOR.
 */
export type ParticipantRole = 'STUDENT' | 'PROFESSOR' | 'ADMIN' | 'GESTOR';

/** What an archive keeps. The interceptor reads the snake_case wire. */
export interface ArchiveFlags {
  readonly archiveEffect: 'NONE' | 'ARCHIVED';
  readonly aiInteractionsPreserved: boolean;
  readonly pendingModerationKept: boolean;
}

/** One participant of a conversation, with the role they hold in that room. */
export interface ConversationMember {
  readonly userId: string;
  readonly role: string;
}

/** One room returned by `GET /api/notifications/chat/conversations`. */
export interface Conversation {
  readonly id: string;
  readonly kind: ConversationKind;
  readonly courseId: string | null;
  readonly access: RoomAccess;
  readonly canWrite: boolean;
  readonly archive: ArchiveFlags;
  readonly memberIds: readonly string[];
  /**
   * Participants with their role. Absent on older payloads: the ids stay in
   * `memberIds` and the role is resolved from the roster.
   */
  readonly members?: readonly ConversationMember[];
  /** Whether the signed-in person silenced the notices of this room (HU3/17). */
  readonly muted: boolean;
}

/**
 * Answer of `PUT /api/notifications/chat/channels/{channelId}/mute`.
 * The case converter reads the `channel_id` wire key as camelCase. The call is
 * idempotent: asking for the state a channel already has answers the same way.
 */
export interface ChannelMuteState {
  readonly channelId: string;
  readonly muted: boolean;
}

/** One person the caller already knows and offers to chat. */
export interface DirectoryPerson {
  readonly id: string;
  readonly role: ParticipantRole;
}

/** One course roster the caller already knows. */
export interface DirectoryCourse {
  readonly id: string;
  readonly phase: string;
  readonly studentIds: readonly string[];
  readonly teacherIds: readonly string[];
}

/** `POST /api/notifications/chat/directory`. Chat does not own users, so the caller supplies them. */
export interface DirectoryRequest {
  readonly actor: DirectoryPerson;
  readonly people: readonly DirectoryPerson[];
  readonly courses: readonly DirectoryCourse[];
}

/** One room the directory says the actor may open. */
export interface ConversationOffer {
  readonly kind: ConversationKind;
  readonly courseId: string | null;
  readonly peerId: string | null;
  readonly access: RoomAccess;
}

/**
 * `POST /api/notifications/chat/conversations`.
 * Opens the room for one peer. `course` is null for an admin talking to anyone.
 */
export interface OpenConversationRequest {
  readonly actor: DirectoryPerson;
  readonly peer: DirectoryPerson;
  readonly course: DirectoryCourse | null;
  readonly reason?: string | null;
}

/**
 * The message a message answers (HU3/22): who wrote it and its first words, so the quote can be
 * drawn without loading it. When it is not available (hidden, gone) the author and the text are null.
 */
export interface ChatReplyReference {
  readonly messageId: string;
  readonly type: 'QUOTE' | 'THREAD_REPLY';
  readonly authorId: string | null;
  readonly content: string | null;
  readonly available: boolean;
}

/** One stored line from `GET /api/notifications/chat/channels/{channelId}/messages`. */
export interface ChannelMessage {
  readonly id: string;
  readonly authorId: string;
  readonly authorRole: string;
  readonly content: string;
  readonly createdAt: string;
  /** People the message mentions (HU3/16); absent on older backends and plain messages. */
  readonly mentions?: readonly string[];
  /** The message it answers (HU3/22); absent or null when it answers nothing. */
  readonly replyTo?: ChatReplyReference | null;
  /** `AGENT` when the course @agente wrote it; absent on older backends. */
  readonly authorType?: 'USER' | 'AGENT';
  /** Sources of an answer of the agent. */
  readonly citations?: readonly AgentCitation[];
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
  /** People the message mentions (HU3/16), when there are any. */
  readonly mentions?: readonly string[];
  /** The message it answers (HU3/22); absent or null when it answers nothing. */
  readonly replyTo?: ChatReplyReference | null;
  /** Role of the author; `AGENT` for the course @agente. */
  readonly authorRole?: string;
  /** `AGENT` when the course @agente wrote it. */
  readonly authorType?: 'USER' | 'AGENT';
  /** Sources of an answer of the agent. */
  readonly citations?: readonly AgentCitation[];
}

/** The course @agente is preparing an answer to a message of the viewer (private feedback). */
export interface AgentPendingFeedback {
  readonly eventType: 'AGENT_PENDING';
  readonly requestId: string;
  /** Channel of the mention: the queue is the viewer's, not the channel's. Absent on older backends. */
  readonly channelId?: string;
  /** Message of the viewer that mentioned the agent. */
  readonly messageId: string;
}

/** The course @agente will not answer a message of the viewer (private feedback). */
export interface AgentUnavailableFeedback {
  readonly eventType: 'AGENT_UNAVAILABLE';
  readonly requestId: string;
  /** Channel of the mention: the queue is the viewer's, not the channel's. Absent on older backends. */
  readonly channelId?: string;
  readonly messageId?: string;
  /** BLOCKED, DISCARDED, QUOTA_EXCEEDED, LOOP_SUSPECTED, FAILED or TIMEOUT. */
  readonly reason: string;
  readonly retryAfterSeconds?: number | null;
}

/** Why the agent did not answer, for the notice above the composer. */
export interface AgentNotice {
  readonly reason: AgentUnavailableReason;
  readonly retryAfterSeconds: number | null;
}

/** Lifecycle of a channel, as the backend reports it for a course group. */
export type CourseChannelStatus = 'DRAFT' | 'ACTIVE' | 'READ_ONLY';

/** Kind of channel the chat service exposes. */
export type ChannelType = 'COURSE_GROUP' | 'STUDENT_DIRECT' | 'TEACHER_DIRECT' | 'SUPPORT';

/** One member of a course channel with the role they hold inside it. */
export interface CourseChannelMember {
  readonly userId: string;
  readonly role: string;
}

/**
 * `GET /api/notifications/chat/courses/{courseId}/channel`.
 * The case converter turns the snake_case wire into these camelCase fields.
 */
export interface CourseChannel {
  readonly id: string;
  readonly courseId: string;
  readonly type: ChannelType;
  readonly status: CourseChannelStatus;
  readonly members: readonly CourseChannelMember[];
}

/**
 * Reads a course group channel whether the backend names its id `id` or `channel_id`.
 * An empty id means the payload is not a room yet.
 */
export function normalizeCourseChannel(value: unknown): CourseChannel {
  const raw = channelRecord(value);
  const id = firstText(raw['id'], raw['channelId'], raw['conversationId']);
  const courseId = firstText(raw['courseId']);
  const status = raw['status'];
  const members = readMembers(raw);
  return {
    id,
    courseId,
    type: 'COURSE_GROUP',
    status: status === 'DRAFT' || status === 'READ_ONLY' || status === 'ACTIVE' ? status : 'ACTIVE',
    members,
  };
}

/** A channel sometimes arrives nested (`channel`, `data`) instead of at the root. */
function channelRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  if (firstText(raw['id'], raw['channelId'], raw['conversationId'])) return raw;
  for (const key of ['channel', 'data']) {
    const nested = raw[key];
    if (!nested || typeof nested !== 'object' || Array.isArray(nested)) continue;
    const inner = nested as Record<string, unknown>;
    if (firstText(inner['id'], inner['channelId'], inner['conversationId'])) return inner;
  }
  return raw;
}

function firstText(...values: readonly unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function readMembers(raw: Record<string, unknown>): CourseChannelMember[] {
  if (Array.isArray(raw['members'])) {
    return raw['members'].flatMap(member => {
      if (!member || typeof member !== 'object') return [];
      const row = member as Record<string, unknown>;
      const userId = firstText(row['userId'], row['id']);
      if (!userId) return [];
      return [{ userId, role: firstText(row['role']) || 'STUDENT' }];
    });
  }
  if (!Array.isArray(raw['memberIds'])) return [];
  return raw['memberIds'].flatMap(memberId => {
    const userId = firstText(memberId);
    // Ids alone do not say who teaches. An empty role is resolved later from the
    // roster, instead of labelling every author as a student.
    return userId ? [{ userId, role: '' }] : [];
  });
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
 * Blocked-message feedback from `/user/queue/chat-feedback`.
 * The STOMP client applies the same key transform as the HTTP interceptor,
 * so this type is camelCase like the rest of the app.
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
 * - `PENDING_REVIEW`: Under deferred asynchronous evaluation by Capa 2 LLM moderation (F1).
 * - `DELIVERED`: Acknowledged or broadcasted to the channel.
 * - `BLOCKED`: Rejected by backend moderation rules (HU 4/4 / RF-CHT-12).
 * - `FAILED`: Network or transport failure unrelated to moderation.
 */
export type LocalMessageDeliveryStatus =
  'SENDING' | 'PENDING_REVIEW' | 'DELIVERED' | 'BLOCKED' | 'FAILED';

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
  /** Normalized moderation status conforming to frontend integration guide. */
  readonly moderationStatus?: 'ALLOWED' | 'PENDING_REVIEW' | 'BLOCKED';
  /** Flag marking optimistic local status before broadcast confirmation. */
  readonly isPendingLocal?: boolean;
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
  /** People this message mentions, kept so a retry sends them again. */
  readonly mentions?: readonly string[];
  /** The message it answers, kept so a retry sends the same parent again. */
  readonly replyTo?: ChatReplyReference;
  /** Written by the course @agente. */
  readonly agent?: boolean;
  /** Sources of an answer of the agent. */
  readonly citations?: readonly AgentCitation[];
}

/**
 * Body of `SEND /app/channels/{channelId}/send`.
 * The author is the session principal and the channel is the destination.
 * `ChatStompService` turns these camelCase keys into snake_case on the frame.
 */
export interface SendStompChatMessagePayload {
  /** Plain text. Wire key: `content`. */
  readonly content: string;
  /** Client correlation id. Wire key: `client_message_id`. */
  readonly clientMessageId: string;
  /** People the message mentions (HU3/16), absent when it mentions nobody. Wire key: `mentions`. */
  readonly mentions?: readonly string[];
  /** Message this one answers (HU3/22), absent for a plain message. Wire key: `parent_message_id`. */
  readonly parentMessageId?: string;
  /** How it relates to the parent; only a quote is sent. Wire key: `reply_type`. */
  readonly replyType?: 'QUOTE';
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

/** Lifecycle the composer uses to decide if a room still accepts messages. */
export type ChatChannelStatus = 'OPEN' | 'READ_ONLY';

/** Access result for the caller of a conversation. */
export type ChatChannelAccess = 'OPEN' | 'CLOSED';

/** Broker or REST rejection the composer is allowed to explain. */
export interface ChatQueueError {
  readonly status?: number;
  readonly code?: string;
  readonly retryAfterSeconds?: number;
}

/** Active subscription handle returned by the STOMP client. */
export interface StompSubscriptionHandle {
  /** Internal unique subscription identifier. */
  readonly id: string;
  /** STOMP destination string. */
  readonly destination: string;
  /** Method to unsubscribe and release listeners. */
  readonly unsubscribe: () => void;
}

/** Unread count of one channel, from `GET /api/notifications/chat/unread`. */
export interface ChatUnreadChannel {
  /** Channel or conversation identifier. */
  readonly channelId: string;
  /** Messages the caller has not read in that channel. */
  readonly count: number;
}

/**
 * Per-channel unread counts for the signed-in person.
 * `GET /api/notifications/chat/unread`. The case converter reads the snake_case wire,
 * so `channel_id` and the `channels` collection arrive camelCase.
 */
export interface ChatUnreadBreakdown {
  /** Total unread messages across every channel. */
  readonly total: number;
  /** One entry per channel with unread messages. */
  readonly channels: readonly ChatUnreadChannel[];
}
