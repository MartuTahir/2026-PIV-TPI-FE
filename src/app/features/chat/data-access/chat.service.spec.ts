import '@angular/compiler';
import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { Injector } from '@angular/core';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { ChatMessageDto } from './chat.models';
import { ChatService } from './chat.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  postEndpoint = '';
  postBody: unknown;
  postOptions: RequestOptions | undefined;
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

    expect(request.url).toBe('/chat/rooms');
    expect(request.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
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
});
