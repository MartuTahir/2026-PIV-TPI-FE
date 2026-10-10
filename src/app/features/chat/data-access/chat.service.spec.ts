import '@angular/compiler';
import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { Injector } from '@angular/core';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { ChatAppealSubmissionResponse, ChatMessageDto } from './chat.models';
import { ChatService } from './chat.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  postEndpoint = '';
  postBody: unknown;
  postOptions: RequestOptions | undefined;
  postResult: ChatMessageDto | ChatAppealSubmissionResponse = {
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

  post<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.postEndpoint = endpoint;
    this.postBody = body;
    this.postOptions = options;
    return of(this.postResult as unknown as T);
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

  it('queries GET /chat/rooms without converting camelCase', () => {
    const request = httpStub.capturedRequestFns[0]() as HttpResourceRequest;

    expect(request.url).toBe('/notifications/chat/rooms');
    expect(request.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('sends POST /chat/messages as camelCase and returns the backend payload', () => {
    let result: ChatMessageDto | undefined;

    service
      .sendMessage({ roomId: 'room-1', authorId: 'user-1', body: 'hola' })
      .subscribe(response => {
        result = response;
      });

    expect(httpStub.postEndpoint).toBe('/notifications/chat/messages');
    expect(httpStub.postBody).toEqual({
      roomId: 'room-1',
      authorId: 'user-1',
      body: 'hola',
      blocked: false,
    });
    expect(httpStub.postOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(result).toEqual(httpStub.postResult);
  });

  it('submits POST /chat/messages/{messageId}/appeals with converted body casing', () => {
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
