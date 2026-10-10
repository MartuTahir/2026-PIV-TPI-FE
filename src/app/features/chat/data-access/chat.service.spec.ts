import '@angular/compiler';
import {
  HttpClient,
  HttpErrorResponse,
  HttpHeaders,
  HttpResourceRef,
  HttpResourceRequest,
  HttpResponse,
} from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import {
  ChatAppealSubmissionResponse,
  ChatChannelDto,
  ChatChannelMessage,
  ChatRoom,
  EligibilityResponse,
  OpenConversationResponse,
  openedChannelId,
  sharedActiveCourseId,
  toChatRoom,
} from './chat.models';
import { ChatService, chatQueueErrorFromHttp, isNotEligibleError } from './chat.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  postEndpoint = '';
  postBody: unknown;
  postOptions: RequestOptions | undefined;
  getEndpoint = '';
  getOptions: RequestOptions | undefined;
  eligibility: EligibilityResponse = {
    eligible: true,
    shared_active_course_id: 'course-9',
  };

  channels: ChatChannelDto[] = [];

  conversation: OpenConversationResponse = { channel_id: 'channel-9' };
  postResult: unknown;

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.getEndpoint = endpoint;
    this.getOptions = options;
    const payload = endpoint.includes('/channels') ? this.channels : this.eligibility;
    return of(payload as unknown as T);
  }

  post<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.postEndpoint = endpoint;
    this.postBody = body;
    this.postOptions = options;
    const payload = endpoint.includes('/conversations') ? this.conversation : this.postResult;
    return of(payload as T);
  }
}

class HttpClientStub {
  url = '';
  body: unknown;
  status = 201;
  responseBody: ChatChannelMessage = {
    id: 'msg-1',
    channel_id: 'room-1',
    sender_id: 'user-1',
    content: 'hola',
    created_at: '2026-10-08T00:00:00Z',
    parent_message_id: null,
    reply_type: null,
  };

  post(url: string, body: unknown): Observable<HttpResponse<ChatChannelMessage>> {
    this.url = url;
    this.body = body;
    return of(new HttpResponse({ status: this.status, body: this.responseBody }));
  }
}

describe('ChatService', () => {
  let service: ChatService;
  let httpStub: HttpGenericServiceStub;
  let httpClient: HttpClientStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    httpClient = new HttpClientStub();
    TestBed.configureTestingModule({
      providers: [
        ChatService,
        { provide: HttpGenericService, useValue: httpStub },
        { provide: HttpClient, useValue: httpClient },
      ],
    });
    service = TestBed.inject(ChatService);
  });

  it('queries GET /notifications/chat/channels without converting camelCase', () => {
    const request = httpStub.capturedRequestFns[0]() as HttpResourceRequest;

    expect(request.url).toBe('/notifications/chat/channels');
    expect(request.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('maps ACTIVE to an open room and READ_ONLY to a closed room', () => {
    httpStub.channels = [
      { id: 'room-1', name: 'Comisión', status: 'ACTIVE' },
      { id: 'room-2', name: 'Cerrada', status: 'READ_ONLY' },
    ];
    let result: ChatRoom[] | undefined;

    service.getChannels().subscribe(response => {
      result = response;
    });

    expect(httpStub.getEndpoint).toBe('/notifications/chat/channels');
    expect(result?.map(room => room.status)).toEqual(['OPEN', 'READ_ONLY']);
    expect(toChatRoom({ id: 'room-1', name: 'Comisión', status: 'ACTIVE' }).status).toBe('OPEN');
  });

  it('opens a direct conversation with the shared course id', () => {
    let result: OpenConversationResponse | undefined;

    service.openConversation('actor-1', 'student 2', 'course-9').subscribe(response => {
      result = response;
    });

    expect(httpStub.postEndpoint).toBe('/notifications/chat/conversations');
    expect(httpStub.postBody).toEqual({
      actor: { id: 'actor-1', role: 'STUDENT' },
      peer: { id: 'student 2', role: 'STUDENT' },
      course: {
        id: 'course-9',
        phase: 'ACTIVE',
        student_ids: ['actor-1', 'student 2'],
        teacher_ids: [],
      },
    });
    expect(httpStub.postOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(openedChannelId(result ?? {})).toBe('channel-9');
  });

  it('posts a channel message and treats 201, 200 and 202 differently', () => {
    const outcomes: string[] = [];

    service.postChannelMessage('room 1', 'hola', 'client-1').subscribe(result => {
      outcomes.push(result.outcome);
    });
    httpClient.status = 200;
    service.postChannelMessage('room 1', 'hola', 'client-1').subscribe(result => {
      outcomes.push(result.outcome);
    });
    httpClient.status = 202;
    service.postChannelMessage('room 1', 'hola', 'client-1').subscribe(result => {
      outcomes.push(result.outcome);
    });

    expect(httpClient.url).toBe('/api/notifications/chat/channels/room%201/messages');
    expect(httpClient.body).toEqual({ content: 'hola', client_message_id: 'client-1' });
    expect(outcomes).toEqual(['created', 'existing', 'pending']);
  });

  it('recognises a 403 NOT_ELIGIBLE body', () => {
    expect(
      isNotEligibleError(new HttpErrorResponse({ status: 403, error: { reason: 'NOT_ELIGIBLE' } })),
    ).toBe(true);
    expect(
      isNotEligibleError(new HttpErrorResponse({ status: 403, error: { reason: 'OTHER' } })),
    ).toBe(false);
  });

  it('checks GET /notifications/chat/eligibility/{recipientId} without converting camelCase', () => {
    let result: EligibilityResponse | undefined;

    service.checkEligibility('student 2').subscribe(response => {
      result = response;
    });

    expect(httpStub.getEndpoint).toBe('/notifications/chat/eligibility/student%202');
    expect(httpStub.getOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(result?.eligible).toBe(true);
    expect(result?.shared_active_course_id).toBe('course-9');
  });

  it('reads the shared course id from either wire casing', () => {
    expect(sharedActiveCourseId({ eligible: true, shared_active_course_id: 'course-a' })).toBe(
      'course-a',
    );
    expect(sharedActiveCourseId({ eligible: true, sharedActiveCourseId: 'course-b' })).toBe(
      'course-b',
    );
    expect(sharedActiveCourseId({ eligible: false })).toBeNull();
  });

  it('reads REST 429 seconds from Retry-After', () => {
    expect(
      chatQueueErrorFromHttp(
        new HttpErrorResponse({
          status: 429,
          error: { reason: 'RATE_LIMITED' },
          headers: new HttpHeaders({ 'Retry-After': '5' }),
        }),
      ),
    ).toEqual({ status: 429, code: 'RATE_LIMITED', retryAfterSeconds: 5 });
  });

  it('submits POST /notifications/chat/messages/{messageId}/appeals with converted body casing', () => {
    httpStub.postResult = {
      appealId: 'appeal-1',
      messageId: 'server-msg-1',
      status: 'PENDING',
      createdAt: '2026-10-09T12:00:00Z',
    };

    let result: ChatAppealSubmissionResponse | undefined;

    service.submitAppeal('server-msg-1', 'Quiero que revisen este bloqueo.').subscribe(response => {
      result = response;
    });

    expect(httpStub.postEndpoint).toBe('/notifications/chat/messages/server-msg-1/appeals');
    expect(httpStub.postBody).toEqual({ appealReason: 'Quiero que revisen este bloqueo.' });
    expect(httpStub.postOptions).toBeUndefined();
    expect(result).toEqual(httpStub.postResult);
  });
});
