import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import {
  ChatAppealSubmissionRequest,
  ChatAppealSubmissionResponse,
  ChatMessageDto,
  ChatRoom,
  SendChatMessageRequest,
} from './chat.models';

/** tpi-notifications chat is camelCase-native (Java records). */
const CHAT_REQUEST_OPTIONS = {
  context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
};

const CHAT_API = '/notifications/chat';

/**
 * Data-access for Tema 11 chat.
 * Queries rooms with httpResource. Sending a message is a command (POST).
 */
@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly http = inject(HttpGenericService);

  /** Reactive query for `GET /api/notifications/chat/rooms`. */
  readonly rooms = this.http.resource<ChatRoom[]>(() => ({
    url: `${CHAT_API}/rooms`,
    context: CHAT_REQUEST_OPTIONS.context,
  }));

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

  /** Submits a student appeal for a persisted blocked message. */
  submitAppeal(messageId: string, appealReason: string): Observable<ChatAppealSubmissionResponse> {
    const payload: ChatAppealSubmissionRequest = { appealReason };
    return this.http.post<ChatAppealSubmissionResponse, ChatAppealSubmissionRequest>(
      `${CHAT_API}/messages/${messageId}/appeals`,
      payload,
    );
  }
}
