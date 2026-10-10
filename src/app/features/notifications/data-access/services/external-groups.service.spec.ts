import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../core/http/http-generic.service';
import { ExternalGroupView, TelegramBindCodeResponse } from '../external-groups.model';
import { ExternalGroupsService } from './external-groups.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  putEndpoint = '';
  putBody: unknown;
  postEndpoint = '';
  options: RequestOptions | undefined;

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }

  put<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.putEndpoint = endpoint;
    this.putBody = body;
    this.options = options;
    return of({
      telegramJoinUrl: 'https://t.me/piv',
      discordJoinUrl: null,
      telegramReady: true,
      discordReady: false,
    } as unknown as T);
  }

  post<T>(endpoint: string, _body: unknown, options?: RequestOptions): Observable<T> {
    this.postEndpoint = endpoint;
    this.options = options;
    return of({
      deepLink: 'https://t.me/bot?start=BIND-1',
      expiresAt: '2026-10-08T12:00:00Z',
    } as unknown as T);
  }
}

describe('ExternalGroupsService', () => {
  let service: ExternalGroupsService;
  let httpStub: HttpGenericServiceStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [ExternalGroupsService, { provide: HttpGenericService, useValue: httpStub }],
    });
    service = TestBed.inject(ExternalGroupsService);
  });

  it('watches GET /notifications/courses/{courseId}/external-groups in camelCase', () => {
    const courseId = signal('course 1');
    service.watch(courseId);
    const request = httpStub.capturedRequestFns[0]() as HttpResourceRequest;

    expect(request.url).toBe('/notifications/courses/course%201/external-groups');
    expect(request.context).toBeUndefined();
  });

  it('skips the query when the course id is empty', () => {
    service.watch(signal(''));

    expect(httpStub.capturedRequestFns[0]()).toBeUndefined();
  });

  it('saves URLs with PUT and requests a bind code with POST', () => {
    let saved: ExternalGroupView | undefined;
    let code: TelegramBindCodeResponse | undefined;

    service
      .save('course-1', {
        telegramInviteUrl: 'https://t.me/piv',
        discordInviteUrl: null,
        discordWebhookUrl: 'https://discord.com/api/webhooks/1',
      })
      .subscribe(response => {
        saved = response;
      });
    service.createBindCode('course-1').subscribe(response => {
      code = response;
    });

    expect(httpStub.putEndpoint).toBe('/notifications/courses/course-1/external-groups');
    expect(httpStub.putBody).toEqual({
      telegramInviteUrl: 'https://t.me/piv',
      discordInviteUrl: null,
      discordWebhookUrl: 'https://discord.com/api/webhooks/1',
    });
    expect(httpStub.postEndpoint).toBe(
      '/notifications/courses/course-1/external-groups/telegram/bind-code',
    );
    expect(httpStub.options).toBeUndefined();
    expect(saved?.telegramJoinUrl).toBe('https://t.me/piv');
    expect(code?.deepLink).toBe('https://t.me/bot?start=BIND-1');
  });
});
