import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  ChannelMuteState,
  ChannelMessagePage,
  ChatMessageDto,
  ChatRoom,
  ChatUnreadBreakdown,
  Conversation,
  ConversationOffer,
  CourseChannel,
  CreateBroadcastRequest,
  CreateFriendGroupRequest,
  CreateMessageRequest,
  DirectoryRequest,
  GroupInvitation,
  MessageRequest,
  MessageRequestFolder,
  MessageRequestOutcome,
  MessageRequestPage,
  OpenConversationRequest,
  SendChatMessageRequest,
  normalizeCourseChannel,
} from './chat.models';

const CHAT_API = '/notifications/chat';
/** `HttpGenericService` prefixes `/api`, so this is `POST /api/notifications/chat/broadcasts`. */
const BROADCASTS_PATH = `${CHAT_API}/broadcasts`;

/**
 * Context of the calls that the chat panel makes for its own sake (badges, channel lookup,
 * directory) and whose failure it already absorbs: the person did not ask for them, so a toast
 * about a channel they never opened only gets in the way.
 */
const QUIET_FAILURE = { context: new HttpContext().set(SKIP_ERROR_TOAST, true) };

/** Most message requests the panel reads in one go; the folder total says if there are more. */
const MESSAGE_REQUESTS_PAGE_SIZE = 50;

/** Lines asked for around one message: 15 before, the message and 15 after (HU3/16). */
export const AROUND_PAGE_SIZE = 31;

/**
 * Data-access for Tema 11 chat.
 * Models stay camelCase. `caseConverterInterceptor` writes snake_case on the wire.
 */
@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly http = inject(HttpGenericService);

  /** Reactive query for `GET /api/notifications/chat/channels`. */
  readonly rooms = this.http.resource<ChatRoom[]>(() => ({
    url: `${CHAT_API}/channels`,
  }));

  /**
   * Rooms the signed-in person may see, including 1:1 chats.
   * The gateway supplies the caller. This client does not send `X-User-Id`.
   */
  readonly conversations = this.http.resource<Conversation[]>(() => ({
    url: `${CHAT_API}/conversations`,
  }));

  /**
   * The single group channel of a course, with its state and members.
   * The backend hides a DRAFT channel from students.
   */
  courseChannel(courseId: () => string | undefined): HttpResourceRef<CourseChannel | undefined> {
    return this.http.resource<CourseChannel>(
      () => {
        const id = courseId();
        if (!id) {
          return undefined;
        }
        return { url: `${CHAT_API}/courses/${id}/channel` };
      },
      { parse: normalizeCourseChannel },
    );
  }

  /**
   * Newest-first history of one channel the caller belongs to.
   * The case converter reads `messages` and `next_cursor` as camelCase.
   * With a message to focus, it asks for the lines around it instead of the newest ones, so a
   * mention notification opens on that message however old it is (HU3/16).
   */
  history(
    channelId: () => string | undefined,
    aroundMessageId: () => string | null | undefined = () => null,
  ): HttpResourceRef<ChannelMessagePage | undefined> {
    return this.http.resource<ChannelMessagePage>(() => {
      const id = channelId();
      if (!id) {
        return undefined;
      }
      const around = aroundMessageId();
      return around
        ? {
            url: `${CHAT_API}/channels/${id}/messages`,
            params: { around, size: AROUND_PAGE_SIZE },
          }
        : { url: `${CHAT_API}/channels/${id}/messages` };
    });
  }

  /** Whether the signed-in person may read and write this room. */
  access(channelId: () => string | undefined): HttpResourceRef<Conversation | undefined> {
    return this.http.resource<Conversation>(() => {
      const id = channelId();
      if (!id) {
        return undefined;
      }
      return { url: `${CHAT_API}/conversations/${id}/access` };
    });
  }

  /** People the caller may open a room with. This does not create the room. */
  directory(request: DirectoryRequest): Observable<ConversationOffer[]> {
    return this.http.post<ConversationOffer[], DirectoryRequest>(
      `${CHAT_API}/directory`,
      request,
      QUIET_FAILURE,
    );
  }

  /** Opens one offered room and returns it. */
  openConversation(request: OpenConversationRequest): Observable<Conversation> {
    return this.http.post<Conversation, OpenConversationRequest>(
      `${CHAT_API}/conversations`,
      request,
    );
  }

  /**
   * Sends a message to a room. The backend may mark it as blocked.
   * The live thread sends over STOMP. This command is the legacy HTTP send.
   */
  sendMessage(request: SendChatMessageRequest): Observable<ChatMessageDto> {
    const payload: ChatMessageDto = {
      roomId: request.roomId,
      authorId: request.authorId,
      body: request.body,
      blocked: false,
    };
    return this.http.post<ChatMessageDto, ChatMessageDto>(`${CHAT_API}/messages`, payload);
  }

  /**
   * Marks a channel as read for the signed-in person (`POST /api/notifications/chat/channels/{id}/read`).
   * The answer carries the badge that remains, which the caller refreshes with {@link unreadBreakdown}.
   */
  markRead(channelId: string): Observable<unknown> {
    return this.http.post<unknown, Record<string, never>>(
      `${CHAT_API}/channels/${channelId}/read`,
      {},
      QUIET_FAILURE,
    );
  }

  /**
   * Silences or unsilences a channel for the signed-in person
   * (`PUT /api/notifications/chat/channels/{channelId}/mute`).
   *
   * The identity comes from the gateway header, so the body carries nothing but the
   * flag. The call is idempotent: asking for the state the channel already has is
   * answered like the first time, not as an error.
   */
  setMuted(channelId: string, muted: boolean): Observable<ChannelMuteState> {
    return this.http.put<ChannelMuteState, { muted: boolean }>(
      `${CHAT_API}/channels/${channelId}/mute`,
      { muted },
    );
  }

  /**
   * Per-channel unread counts for the signed-in person.
   * `GET /api/notifications/chat/unread`.
   */
  unreadBreakdown(): Observable<ChatUnreadBreakdown> {
    return this.http.get<ChatUnreadBreakdown>(`${CHAT_API}/unread`, QUIET_FAILURE);
  }

  /**
   * The single group channel of a course, fetched on demand.
   * The backend hides a DRAFT channel from students.
   */
  fetchCourseChannel(courseId: string): Observable<CourseChannel> {
    return this.http
      .get<unknown>(`${CHAT_API}/courses/${courseId}/channel`, QUIET_FAILURE)
      .pipe(map(normalizeCourseChannel));
  }

  /**
   * Hides all messages of a room for the signed-in person only.
   * Messages after clearing remain visible.
   */
  clearRoom(roomId: string): Observable<void> {
    return this.http.post<void, Record<string, never>>(`${CHAT_API}/rooms/${roomId}/clear`, {});
  }

  /**
   * Message requests the signed-in person received in one folder, newest first
   * (`GET /api/notifications/chat/requests?folder=`). Read for the panel's own sake.
   */
  messageRequests(folder: MessageRequestFolder): Observable<MessageRequestPage> {
    return this.http.get<MessageRequestPage>(
      `${CHAT_API}/requests?folder=${folder.toLowerCase()}&size=${MESSAGE_REQUESTS_PAGE_SIZE}`,
      QUIET_FAILURE,
    );
  }

  /** Accepts a message request: both people may write in its room from now on. */
  acceptMessageRequest(requestId: string): Observable<MessageRequestOutcome> {
    return this.http.post<MessageRequestOutcome, Record<string, never>>(
      `${CHAT_API}/requests/${requestId}/accept`,
      {},
    );
  }

  /**
   * Asks someone the caller has never written to (`POST /api/notifications/chat/requests`).
   * The room opens for both only after that person accepts.
   */
  createMessageRequest(request: CreateMessageRequest): Observable<MessageRequest> {
    return this.http.post<MessageRequest, CreateMessageRequest>(`${CHAT_API}/requests`, request);
  }

  /** Declines a message request. The requester is never told. */
  declineMessageRequest(requestId: string): Observable<void> {
    return this.http.post<void, Record<string, never>>(
      `${CHAT_API}/requests/${requestId}/decline`,
      {},
    );
  }

  /**
   * Invitations to friend groups waiting for the signed-in person, newest first
   * (`GET /api/notifications/chat/groups/invitations`, HU-06 T03). Read for the panel's own sake.
   */
  groupInvitations(): Observable<GroupInvitation[]> {
    return this.http.get<GroupInvitation[]>(`${CHAT_API}/groups/invitations`, QUIET_FAILURE);
  }

  /** Accepts an invitation: the signed-in person joins the group and gets the room back. */
  acceptGroupInvitation(invitationId: string): Observable<Conversation> {
    return this.http.post<Conversation, Record<string, never>>(
      `${CHAT_API}/groups/invitations/${invitationId}/accept`,
      {},
    );
  }

  /** Declines an invitation. Nobody is told, and the person can be invited again. */
  declineGroupInvitation(invitationId: string): Observable<void> {
    return this.http.post<void, Record<string, never>>(
      `${CHAT_API}/groups/invitations/${invitationId}/decline`,
      {},
    );
  }

  /**
   * Creates a friend group (`POST /api/notifications/chat/groups`, HU-06): the caller joins it
   * and every person named gets an invitation. A blank title is stored as "Grupo".
   */
  /** Sends one private text to many people (`POST /api/notifications/chat/broadcasts`). */
  createBroadcast(request: CreateBroadcastRequest): Observable<void> {
    return this.http.post<void, CreateBroadcastRequest>(BROADCASTS_PATH, request);
  }

  createFriendGroup(request: CreateFriendGroupRequest): Observable<Conversation> {
    return this.http.post<Conversation, CreateFriendGroupRequest>(`${CHAT_API}/groups`, request);
  }

  /** Invites more people to a friend group the caller belongs to. Members are skipped. */
  inviteToFriendGroup(groupId: string, memberIds: readonly string[]): Observable<Conversation> {
    return this.http.post<Conversation, { memberIds: readonly string[] }>(
      `${CHAT_API}/groups/${groupId}/members`,
      { memberIds },
    );
  }

  /** The caller leaves a friend group. */
  leaveFriendGroup(groupId: string): Observable<void> {
    return this.http.delete<void>(`${CHAT_API}/groups/${groupId}/members/me`);
  }
}
