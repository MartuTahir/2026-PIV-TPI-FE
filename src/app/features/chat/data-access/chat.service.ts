import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable, map } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import {
  ChatChannelDto,
  ChatMessageDto,
  ChatRoom,
  EligibilityResponse,
  OpenConversationRequest,
  OpenConversationResponse,
  SendChatMessageRequest,
  toChatRoom,
} from './chat.models';

/** tpi-notifications chat is camelCase-native (Java records). */
const CHAT_REQUEST_OPTIONS = {
  context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
};

const CHAT_API = '/chat';

/**
 * Data-access for Tema 11 chat.
 * Queries rooms with httpResource. Sending a message is a command (POST).
 */
@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly http = inject(HttpGenericService);

  /** Reactive query for `GET /api/chat/channels`. */
  readonly channels = this.http.resource<ChatChannelDto[]>(() => ({
    url: `${CHAT_API}/channels`,
    context: CHAT_REQUEST_OPTIONS.context,
  }));

  /**
   * Loads channels and maps `ACTIVE` to an open room and `READ_ONLY` to a closed one.
   * Screens should read `channels` so the query stays reactive.
   */
  getChannels(): Observable<ChatRoom[]> {
    return this.http
      .get<ChatChannelDto[]>(`${CHAT_API}/channels`, CHAT_REQUEST_OPTIONS)
      .pipe(map(channels => channels.map(toChatRoom)));
  }

  /**
   * Creates the direct room legitimated by the shared course
   * (`POST /api/chat/conversations`).
   */
  openConversation(recipientId: string, courseId: string): Observable<OpenConversationResponse> {
    const body: OpenConversationRequest = { recipientId, courseId };
    return this.http.post<OpenConversationResponse, OpenConversationRequest>(
      `${CHAT_API}/conversations`,
      body,
      CHAT_REQUEST_OPTIONS,
    );
  }

  /**
   * Checks whether the signed-in student may contact `recipientId`
   * (`GET /api/chat/eligibility/{recipientId}`).
   */
  checkEligibility(recipientId: string): Observable<EligibilityResponse> {
    return this.http.get<EligibilityResponse>(
      `${CHAT_API}/eligibility/${encodeURIComponent(recipientId)}`,
      CHAT_REQUEST_OPTIONS,
    );
  }

  /**
   * Sends a message to a room. The backend may mark it as blocked.
   * History is not listed yet: the chat module does not persist on send.
   */
  sendMessage(request: SendChatMessageRequest): Observable<ChatMessageDto> {
    const payload: ChatMessageDto = {
      roomId: request.roomId,
      authorId: request.authorId,
      body: request.body,
      blocked: false,
    };
    return this.http.post<ChatMessageDto, ChatMessageDto>(
      `${CHAT_API}/messages`,
      payload,
      CHAT_REQUEST_OPTIONS,
    );
  }
}
