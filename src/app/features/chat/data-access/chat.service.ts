import { HttpClient, HttpContext, HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable, map } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { environment } from '../../../../environments/environment';

import {
  ChannelMessagePostResult,
  ChatAppealSubmissionRequest,
  ChatAppealSubmissionResponse,
  ChatChannelDto,
  ChatChannelMessage,
  ChatQueueError,
  ChatRoom,
  EligibilityResponse,
  OpenConversationRequest,
  OpenConversationResponse,
  toChatRoom,
} from './chat.models';

/** Chat JSON stays snake_case. Case conversion is skipped on purpose. */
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
  private readonly httpClient = inject(HttpClient);

  /** Reactive query for `GET /api/notifications/chat/channels`. */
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
   * (`POST /api/notifications/chat/conversations`). Student pairs do not send `reason`.
   */
  openConversation(
    actorId: string,
    recipientId: string,
    courseId: string,
  ): Observable<OpenConversationResponse> {
    const body: OpenConversationRequest = {
      actor: { id: actorId, role: 'STUDENT' },
      peer: { id: recipientId, role: 'STUDENT' },
      course: {
        id: courseId,
        phase: 'ACTIVE',
        student_ids: [actorId, recipientId],
        teacher_ids: [],
      },
    };
    return this.http.post<OpenConversationResponse, OpenConversationRequest>(
      `${CHAT_API}/conversations`,
      body,
      CHAT_REQUEST_OPTIONS,
    );
  }

  /**
   * Checks whether the signed-in student may contact `recipientId`
   * (`GET /api/notifications/chat/eligibility/{recipientId}`).
   */
  checkEligibility(recipientId: string): Observable<EligibilityResponse> {
    return this.http.get<EligibilityResponse>(
      `${CHAT_API}/eligibility/${encodeURIComponent(recipientId)}`,
      CHAT_REQUEST_OPTIONS,
    );
  }

  /**
   * Stores one message (`POST /api/notifications/chat/channels/{channelId}/messages`).
   * 201 is the first save, 200 is a retry of the same `client_message_id`,
   * and 202 is still waiting on moderation.
   */
  postChannelMessage(
    channelId: string,
    content: string,
    clientMessageId: string,
  ): Observable<ChannelMessagePostResult> {
    return this.httpClient
      .post<ChatChannelMessage>(
        `${environment.apiUrl}${CHAT_API}/channels/${encodeURIComponent(channelId)}/messages`,
        { content, client_message_id: clientMessageId },
        { context: CHAT_REQUEST_OPTIONS.context, observe: 'response' },
      )
      .pipe(map(classifyPostedMessage));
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

/**
 * REST rejection. `429` seconds come from the `Retry-After` header,
 * and the body is `{ "reason": "RATE_LIMITED" }`.
 */
export function chatQueueErrorFromHttp(error: HttpErrorResponse): ChatQueueError {
  const body = error.error as { reason?: unknown } | null;
  const reason = typeof body?.reason === 'string' ? body.reason : undefined;
  const retryHeader = error.headers.get('Retry-After')?.trim();
  const retryAfterSeconds =
    retryHeader !== undefined && /^\d+$/.test(retryHeader) ? Number(retryHeader) : undefined;
  const parsed: ChatQueueError = { status: error.status };
  if (reason) {
    parsed.code = reason;
  }
  if (retryAfterSeconds !== undefined) {
    parsed.retryAfterSeconds = retryAfterSeconds;
  }
  return parsed;
}

/** 403 `{ "reason": "NOT_ELIGIBLE" }` must not open a direct room. */
export function isNotEligibleError(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 403) {
    return false;
  }
  const body = error.error as { reason?: unknown } | null;
  return body?.reason === 'NOT_ELIGIBLE';
}

function classifyPostedMessage(
  response: HttpResponse<ChatChannelMessage>,
): ChannelMessagePostResult {
  if (response.status === 202 || !response.body) {
    return { outcome: 'pending' };
  }
  if (response.status === 200) {
    return { outcome: 'existing', message: response.body };
  }
  return { outcome: 'created', message: response.body };
}
