import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../../core/interceptors/case-converter.interceptor';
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
      telegram_join_url: 'https://t.me/piv',
      discord_join_url: null,
      telegram_ready: true,
      discord_ready: false,
      status: 'ACTIVE',
    } as unknown as T);
  }

  post<T>(endpoint: string, _body: unknown, options?: RequestOptions): Observable<T> {
    this.postEndpoint = endpoint;
    this.options = options;
    if (endpoint.endsWith('/close')) {
      return of({
        telegram_join_url: null,
        discord_join_url: null,
        telegram_ready: false,
        discord_ready: false,
        status: 'CLOSED',
        closed_at: '2026-10-18T12:00:00Z',
      } as unknown as T);
    }
    return of({
      deep_link: 'https://t.me/bot?start=BIND-1',
      expires_at: '2026-10-08T12:00:00Z',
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
    expect(request.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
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
        telegram_invite_url: 'https://t.me/piv',
        discord_invite_url: null,
        discord_webhook_url: 'https://discord.com/api/webhooks/1',
      })
      .subscribe(response => {
        saved = response;
      });
    service.createBindCode('course-1').subscribe(response => {
      code = response;
    });

    expect(httpStub.putEndpoint).toBe('/notifications/courses/course-1/external-groups');
    expect(httpStub.putBody).toEqual({
      telegram_invite_url: 'https://t.me/piv',
      discord_invite_url: null,
      discord_webhook_url: 'https://discord.com/api/webhooks/1',
    });
    expect(httpStub.postEndpoint).toBe(
      '/notifications/courses/course-1/external-groups/telegram/bind-code',
    );
    expect(httpStub.options?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(saved?.telegram_join_url).toBe('https://t.me/piv');
    expect(code?.deep_link).toBe('https://t.me/bot?start=BIND-1');
  });

  it('closes external groups campaign with POST', () => {
    let closed: ExternalGroupView | undefined;

    service.closeCampaign('course-1').subscribe(response => {
      closed = response;
    });

    expect(httpStub.postEndpoint).toBe('/notifications/courses/course-1/external-groups/close');
    expect(httpStub.options?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(closed?.status).toBe('CLOSED');
  });
});
