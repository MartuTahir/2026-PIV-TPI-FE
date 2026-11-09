import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { ApiError, type ProblemDetails } from '../../../core/models/problem-details.model';
import { ToastService } from '../../../core/services/toast.service';

import { createConfirmFlow } from './confirm-flow';
import { MyPrivacyStore } from './my-privacy.store';
import { PrivacyInboxStore } from './privacy-inbox.store';

const page = (content: unknown[], total = content.length): Record<string, unknown> => ({
  content,
  page: 0,
  size: 8,
  total_elements: total,
  total_pages: 1,
});

function configure(): HttpTestingController {
  TestBed.configureTestingModule({
    providers: [
      provideSpanishI18n(),
      provideHttpClient(withInterceptors([caseConverterInterceptor])),
      provideHttpClientTesting(),
      PrivacyInboxStore,
      MyPrivacyStore,
    ],
  });
  return TestBed.inject(HttpTestingController);
}

describe('PrivacyInboxStore', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    http = configure();
  });
  afterEach(() => http.verify());

  it('reads the organization inbox first and goes back to page 0 when the filter changes', () => {
    const store = TestBed.inject(PrivacyInboxStore);
    TestBed.tick();
    http
      .expectOne(r => r.url === '/api/users/admin/privacy/data-requests/paged')
      .flush(page([{ id: 'r1', status: 'RECEIVED' }]));
    http
      .expectOne('/api/users/admin/privacy/data-requests/summary')
      .flush({ by_status: {}, overdue: 0 });
    http
      .expectOne(r => r.url === '/api/users/admin/privacy/tasks')
      .flush({ open_count: 0, tasks: [] });

    store.setPage(2);
    store.setStatus('IN_REVIEW');
    expect(store.page()).toBe(0);
    TestBed.tick();
    const req = http.expectOne(r => r.url === '/api/users/admin/privacy/data-requests/paged');
    expect(req.request.params.get('status')).toBe('IN_REVIEW');
    expect(req.request.params.get('page')).toBe('0');
    req.flush(page([]));
  });

  it('switches to the platform endpoints and counts open requests, overdue and pending', async () => {
    const store = TestBed.inject(PrivacyInboxStore);
    store.setScope('platform');
    TestBed.tick();
    http
      .expectOne(r => r.url === '/api/users/platform/privacy/data-requests/paged')
      .flush(page([]));
    http.expectOne('/api/users/platform/privacy/data-requests/summary').flush({
      by_status: { RECEIVED: 2, IN_REVIEW: 1, INFORMED: 5 },
      overdue: 1,
    });
    http
      .expectOne(r => r.url === '/api/users/platform/privacy/tasks')
      .flush({
        open_count: 3,
        tasks: [],
      });

    await vi.waitFor(() => {
      TestBed.tick();
      // Closed requests are not "open".
      expect(store.openCount()).toBe(3);
    });
    expect(store.overdueCount()).toBe(1);
    expect(store.pendingCount()).toBe(3);
  });
});

describe('MyPrivacyStore', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    http = configure();
  });
  afterEach(() => http.verify());

  it('knows the types that already have an open request', async () => {
    const store = TestBed.inject(MyPrivacyStore);
    TestBed.tick();
    http
      .expectOne('/api/users/me/privacy/overview')
      .flush({ profile: {}, open_requests: 1, terms: [] });
    http
      .expectOne(r => r.url === '/api/users/me/data-requests/paged')
      .flush(
        page([
          { id: 'a', type: 'ERASURE', status: 'IN_REVIEW' },
          { id: 'b', type: 'ACCESS', status: 'INFORMED' },
        ]),
      );
    http.expectOne('/api/users/me/privacy/objections').flush([]);
    http.expectOne('/api/users/me/privacy/ai-consent').flush({ granted: false });

    await vi.waitFor(() => {
      TestBed.tick();
      expect(store.rows().length).toBe(2);
    });
    expect(store.openTypes().has('ERASURE')).toBe(true);
    expect(store.openTypes().has('ACCESS')).toBe(false);
  });
});

describe('ConfirmFlow', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  const confirmation = { password: 'x', twoFactorCode: '123456' };

  it('closes, toasts and calls done after a success', () => {
    const toast = TestBed.inject(ToastService);
    const success = vi.spyOn(toast, 'success').mockImplementation(() => '');
    const flow = TestBed.runInInjectionContext(() => createConfirmFlow());
    const done = vi.fn();
    flow.ask({ title: 't', successKey: 'privacy.form.sent', run: () => of(null), done });

    flow.confirm(confirmation);

    expect(flow.pending()).toBeNull();
    expect(success).toHaveBeenCalledOnce();
    expect(done).toHaveBeenCalledOnce();
  });

  it('stays open and tells the failure inside the dialog, never as a toast', () => {
    const toast = TestBed.inject(ToastService);
    const error = vi.spyOn(toast, 'error').mockImplementation(() => '');
    const flow = TestBed.runInInjectionContext(() => createConfirmFlow());
    const problem = { status: 403, code: 'USERS_PRIVACY_CONFIRMATION_REQUIRED' } as ProblemDetails;
    flow.ask({
      title: 't',
      run: () => throwError(() => new ApiError(problem, null, 'Confirmá de nuevo')),
    });

    flow.confirm(confirmation);

    expect(flow.pending()).not.toBeNull();
    expect(flow.busy()).toBe(false);
    expect(flow.error()).toBe('Confirmá de nuevo');
    expect(error).not.toHaveBeenCalled();
  });

  it('tells a failure it does not know with the generic text', () => {
    const flow = TestBed.runInInjectionContext(() => createConfirmFlow());
    flow.ask({ title: 't', run: () => throwError(() => new Error('boom')) });
    flow.confirm(confirmation);
    expect(flow.error()).toBe('No pudimos completar la acción. Probá de nuevo.');
  });

  it('runs the cancel hook only when the person closes without confirming', () => {
    const flow = TestBed.runInInjectionContext(() => createConfirmFlow());
    const cancelled = vi.fn();
    flow.ask({ title: 't', run: () => of(null), cancelled });
    flow.cancel();
    expect(cancelled).toHaveBeenCalledOnce();
    expect(flow.pending()).toBeNull();
  });
});
