import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import {
  ChatAppealSubmissionRequest,
  ChatAppealSubmissionResponse,
  ChannelMessagePage,
  ChatMessageDto,
  ChatRoom,
  ChatUnreadBreakdown,
  Conversation,
  ConversationOffer,
  CourseChannel,
  DirectoryRequest,
  OpenConversationRequest,
  SendChatMessageRequest,
} from './chat.models';

const CHAT_API = '/notifications/chat';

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
    return this.http.resource<CourseChannel>(() => {
      const id = courseId();
      if (!id) {
        return undefined;
      }
      return { url: `${CHAT_API}/courses/${id}/channel` };
    });
  }

  /**
   * Newest-first history of one channel the caller belongs to.
   * The case converter reads `messages` and `next_cursor` as camelCase.
   */
  history(channelId: () => string | undefined): HttpResourceRef<ChannelMessagePage | undefined> {
    return this.http.resource<ChannelMessagePage>(() => {
      const id = channelId();
      if (!id) {
        return undefined;
      }
      return { url: `${CHAT_API}/channels/${id}/messages` };
    });
  }

  /**
   * User ids currently in the channel. Empty when the caller is not a member.
   * Names are not part of this contract.
   */
  presence(channelId: () => string | undefined): HttpResourceRef<string[] | undefined> {
    return this.http.resource<string[]>(() => {
      const id = channelId();
      if (!id) {
        return undefined;
      }
      return { url: `${CHAT_API}/channels/${id}/presence` };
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
    return this.http.post<ConversationOffer[], DirectoryRequest>(`${CHAT_API}/directory`, request);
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
    );
  }

  /** Submits a student appeal for a persisted blocked message. */
  submitAppeal(messageId: string, appealReason: string): Observable<ChatAppealSubmissionResponse> {
    const payload: ChatAppealSubmissionRequest = { appealReason };
    return this.http.post<ChatAppealSubmissionResponse, ChatAppealSubmissionRequest>(
      `${CHAT_API}/messages/${messageId}/appeals`,
      payload,
    );
  }

  /**
   * Per-channel unread counts for the signed-in person.
   * `GET /api/notifications/chat/unread`.
   */
  unreadBreakdown(): Observable<ChatUnreadBreakdown> {
    return this.http.get<ChatUnreadBreakdown>(`${CHAT_API}/unread`);
  }

  /**
   * The single group channel of a course, fetched on demand.
   * The backend hides a DRAFT channel from students.
   */
  fetchCourseChannel(courseId: string): Observable<CourseChannel> {
    return this.http.get<CourseChannel>(`${CHAT_API}/courses/${courseId}/channel`);
  }
}
