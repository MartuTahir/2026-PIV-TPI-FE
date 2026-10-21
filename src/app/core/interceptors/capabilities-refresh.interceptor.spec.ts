import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UserCapabilitiesService } from '../services/user-capabilities.service';
import { capabilitiesRefreshInterceptor } from './capabilities-refresh.interceptor';

describe('capabilitiesRefreshInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let capabilities: {
    refreshAfterMutation: ReturnType<typeof vi.fn>;
    refreshAfterForbidden: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    capabilities = {
      refreshAfterMutation: vi.fn(),
      refreshAfterForbidden: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([capabilitiesRefreshInterceptor])),
        provideHttpClientTesting(),
        { provide: UserCapabilitiesService, useValue: capabilities },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    controller.verify();
    TestBed.resetTestingModule();
  });

  it('refreshes after a successful Users mutation', () => {
    http.post('/api/users', { email: 'user@example.test' }).subscribe();
    controller.expectOne('/api/users').flush({});

    expect(capabilities.refreshAfterMutation).toHaveBeenCalledOnce();
    expect(capabilities.refreshAfterForbidden).not.toHaveBeenCalled();
  });

  it('refreshes after a 403 without replaying the original request or clearing the session', () => {
    const receivedError = vi.fn();
    http.get('/api/users').subscribe({ error: receivedError });
    controller.expectOne('/api/users').flush({}, { status: 403, statusText: 'Forbidden' });

    expect(receivedError).toHaveBeenCalledOnce();
    expect(receivedError.mock.calls[0]?.[0]).toBeInstanceOf(HttpErrorResponse);
    expect(capabilities.refreshAfterForbidden).toHaveBeenCalledOnce();
    expect(capabilities.refreshAfterMutation).not.toHaveBeenCalled();
    controller.expectNone('/api/users');
  });

  it('does not recursively refresh a failed capabilities request', () => {
    const receivedError = vi.fn();
    http.get('/api/users/me/capabilities').subscribe({ error: receivedError });
    controller
      .expectOne('/api/users/me/capabilities')
      .flush({}, { status: 403, statusText: 'Forbidden' });

    expect(receivedError).toHaveBeenCalledOnce();
    expect(capabilities.refreshAfterForbidden).not.toHaveBeenCalled();
  });
});
