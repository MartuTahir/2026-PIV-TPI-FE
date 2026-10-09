import '@angular/compiler';
import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { Injector } from '@angular/core';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import {
  ChatChannelDto,
  ChatMessageDto,
  ChatRoom,
  EligibilityResponse,
  OpenConversationResponse,
  openedChannelId,
  sharedActiveCourseId,
  toChatRoom,
} from './chat.models';
import { ChatService } from './chat.service';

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

  conversation: OpenConversationResponse = { channelId: 'channel-9' };

  postResult: ChatMessageDto = {
    roomId: 'room-1',
    authorId: 'user-1',
    body: 'hola',
    blocked: false,
  };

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
    return of(payload as unknown as T);
  }
}

describe('ChatService', () => {
  let service: ChatService;
  let httpStub: HttpGenericServiceStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    const injector = Injector.create({
      providers: [ChatService, { provide: HttpGenericService, useValue: httpStub }],
    });
    service = injector.get(ChatService);
  });

  it('queries GET /chat/channels without converting camelCase', () => {
    const request = httpStub.capturedRequestFns[0]() as HttpResourceRequest;

    expect(request.url).toBe('/chat/channels');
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

    expect(httpStub.getEndpoint).toBe('/chat/channels');
    expect(result?.map(room => room.status)).toEqual(['OPEN', 'READ_ONLY']);
    expect(toChatRoom({ id: 'room-1', name: 'Comisión', status: 'ACTIVE' }).status).toBe('OPEN');
  });

  it('opens a direct conversation with the shared course id', () => {
    let result: OpenConversationResponse | undefined;

    service.openConversation('student 2', 'course-9').subscribe(response => {
      result = response;
    });

    expect(httpStub.postEndpoint).toBe('/chat/conversations');
    expect(httpStub.postBody).toEqual({ recipientId: 'student 2', courseId: 'course-9' });
    expect(httpStub.postOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(openedChannelId(result ?? {})).toBe('channel-9');
  });

  it('sends POST /chat/messages as camelCase and returns the backend payload', () => {
    let result: ChatMessageDto | undefined;

    service
      .sendMessage({ roomId: 'room-1', authorId: 'user-1', body: 'hola' })
      .subscribe(response => {
        result = response;
      });

    expect(httpStub.postEndpoint).toBe('/chat/messages');
    expect(httpStub.postBody).toEqual({
      roomId: 'room-1',
      authorId: 'user-1',
      body: 'hola',
      blocked: false,
    });
    expect(httpStub.postOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(result).toEqual(httpStub.postResult);
  });

  it('checks GET /chat/eligibility/{recipientId} without converting camelCase', () => {
    let result: EligibilityResponse | undefined;

    service.checkEligibility('student 2').subscribe(response => {
      result = response;
    });

    expect(httpStub.getEndpoint).toBe('/chat/eligibility/student%202');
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
});
