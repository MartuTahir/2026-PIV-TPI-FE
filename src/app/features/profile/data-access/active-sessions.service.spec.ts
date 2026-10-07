import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { ActiveSessionsService } from './active-sessions.service';

class HttpGenericServiceStub {
  resourceRequest: () => unknown = () => undefined;
  deleteEndpoint = '';
  deleteOptions?: RequestOptions;

  resource(request: () => unknown): object {
    this.resourceRequest = request;
    return {};
  }

  delete<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.deleteEndpoint = endpoint;
    this.deleteOptions = options;
    return of(undefined as T);
  }
}

describe('ActiveSessionsService', () => {
  let service: ActiveSessionsService;
  let httpService: HttpGenericServiceStub;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(ActiveSessionsService);
  });

  it('loads active sessions from the authenticated users endpoint', () => {
    service.activeSessionsResource();

    expect(httpService.resourceRequest()).toBe('/api/users/auth/sessions');
  });

  it('closes one session through the shared case converter', () => {
    service.closeSession('sid-2').subscribe();

    expect(httpService.deleteEndpoint).toBe('/api/users/auth/sessions/sid-2');
    expect(httpService.deleteOptions).toBeUndefined();
  });

  it('closes all sessions except the current one', () => {
    service.closeOtherSessions().subscribe();

    expect(httpService.deleteEndpoint).toBe('/api/users/auth/sessions');
    expect(httpService.deleteOptions).toBeUndefined();
  });
});
