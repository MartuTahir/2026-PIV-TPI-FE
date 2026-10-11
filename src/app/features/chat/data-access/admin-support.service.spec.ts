import '@angular/compiler';
import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { Injector, signal } from '@angular/core';
import { Observable, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import { AdminSupportService } from './admin-support.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  postEndpoint = '';
  postBody: unknown;

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }

  post<T>(endpoint: string, body: unknown): Observable<T> {
    this.postEndpoint = endpoint;
    this.postBody = body;
    return of({ id: 'conv-1' } as unknown as T);
  }
}

describe('AdminSupportService', () => {
  let service: AdminSupportService;
  let httpStub: HttpGenericServiceStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    const injector = Injector.create({
      providers: [
        AdminSupportService,
        { provide: HttpGenericService, useValue: httpStub },
        { provide: AuthService, useValue: { currentUser: signal({ id: 'admin-1' }) } },
      ],
    });
    service = injector.get(AdminSupportService);
  });

  afterEach(() => {
    // no shared state between tests
  });

  it('reads the platform directory from GET /users', () => {
    const request = httpStub.capturedRequestFns[0]() as HttpResourceRequest;
    expect(request.url).toBe('/users');
  });

  it('opens the support room with the admin as actor and the reason', () => {
    service.openSupportConversation('u-1', 'verificar incidente').subscribe();

    expect(httpStub.postEndpoint).toBe('/notifications/chat/conversations');
    expect(httpStub.postBody).toEqual({
      actor: { id: 'admin-1', role: 'ADMIN' },
      offer: {
        kind: 'ADMIN_DIRECT',
        courseId: null,
        peerId: 'u-1',
        access: 'OPEN',
      },
      reason: 'verificar incidente',
    });
  });
});
