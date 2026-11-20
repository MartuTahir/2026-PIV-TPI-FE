import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { CasinoSession } from './casino-play.models';
import { CasinoSessionService } from './casino-session.service';

const BASE = '/api/market/courses/COURSE_1/casino';

const wireSession = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  session_id: 42,
  external_id: 'ext-uuid-1',
  course_id: 'COURSE_1',
  room_id: 9,
  status: 'PENDING_HOLD',
  buy_in: 50,
  chips: 50,
  close_reason: null,
  payout_amount: null,
  last_activity_at: '2026-11-20T01:00:00Z',
  created_at: '2026-11-20T01:00:00Z',
  closed_at: null,
  ...overrides,
});

describe('CasinoSessionService', () => {
  let service: CasinoSessionService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(CasinoSessionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  function inContext<T>(build: () => T): T {
    return runInInjectionContext(TestBed.inject(Injector), build);
  }

  it('opens a session with buy_in in snake_case and suppresses global error toasts', () => {
    let result: CasinoSession | undefined;
    service.open('COURSE_1', 9, 100).subscribe(value => (result = value));

    const req = http.expectOne(`${BASE}/rooms/9/sessions`);
    expect(req.request.method).toBe('POST');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(req.request.body).toEqual({ buy_in: 100 });

    req.flush(wireSession({ buy_in: 100, chips: 100 }));
    expect(result?.sessionId).toBe(42);
    expect(result?.buyIn).toBe(100);
    expect(result?.status).toBe('PENDING_HOLD');
  });

  it('loads one session and own sessions as reactive resources', async () => {
    const [one, mine] = inContext(() => [
      service.session(
        () => 'COURSE_1',
        () => 42,
      ),
      service.mine(() => 'COURSE_1'),
    ]);
    TestBed.tick();

    const oneReq = http.expectOne(`${BASE}/sessions/42`);
    expect(oneReq.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    oneReq.flush(wireSession({ status: 'ACTIVE' }));

    const mineReq = http.expectOne(`${BASE}/sessions`);
    expect(mineReq.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    mineReq.flush({
      content: [wireSession({ status: 'ACTIVE' })],
      page: { size: 20, number: 0, total_elements: 1, total_pages: 1 },
    });

    await TestBed.inject(ApplicationRef).whenStable();
    expect(one.value()?.status).toBe('ACTIVE');
    expect(mine.value()?.content[0].sessionId).toBe(42);
  });

  it('cashes out a session quietly', () => {
    let result: CasinoSession | undefined;
    service.cashOut('COURSE_1', 42).subscribe(value => (result = value));

    const req = http.expectOne(`${BASE}/sessions/42/cash-out`);
    expect(req.request.method).toBe('POST');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush(
      wireSession({ status: 'PAYOUT_PENDING', payout_amount: 80, close_reason: 'CASH_OUT' }),
    );

    expect(result?.status).toBe('PAYOUT_PENDING');
    expect(result?.payoutAmount).toBe(80);
  });

  it('polls waitUntilSettled until the session leaves pending statuses', () => {
    vi.useFakeTimers();
    const statuses: string[] = [];
    let completed = false;

    service.waitUntilSettled('COURSE_1', 42).subscribe({
      next: value => statuses.push(value.status),
      complete: () => {
        completed = true;
      },
    });

    http.expectOne(`${BASE}/sessions/42`).flush(wireSession({ status: 'PENDING_HOLD' }));
    expect(statuses).toEqual(['PENDING_HOLD']);
    expect(completed).toBe(false);

    vi.advanceTimersByTime(1000);
    http.expectOne(`${BASE}/sessions/42`).flush(wireSession({ status: 'PENDING_DEBIT' }));
    expect(statuses).toEqual(['PENDING_HOLD', 'PENDING_DEBIT']);
    expect(completed).toBe(false);

    vi.advanceTimersByTime(1000);
    http.expectOne(`${BASE}/sessions/42`).flush(wireSession({ status: 'ACTIVE' }));
    expect(statuses).toEqual(['PENDING_HOLD', 'PENDING_DEBIT', 'ACTIVE']);
    expect(completed).toBe(true);

    vi.advanceTimersByTime(5000);
    http.expectNone(`${BASE}/sessions/42`);
  });

  it('keeps polling after a transient error instead of failing', () => {
    vi.useFakeTimers();
    const statuses: string[] = [];
    let failed = false;

    service.waitUntilSettled('COURSE_1', 42).subscribe({
      next: value => statuses.push(value.status),
      error: () => {
        failed = true;
      },
    });

    http.expectOne(`${BASE}/sessions/42`).flush(null, { status: 502, statusText: 'Bad Gateway' });
    expect(failed).toBe(false);

    vi.advanceTimersByTime(1000);
    http.expectOne(`${BASE}/sessions/42`).flush(wireSession({ status: 'ACTIVE' }));
    expect(statuses).toEqual(['ACTIVE']);
    expect(failed).toBe(false);
  });

  it('stops polling on unsubscribe and errors after the timeout deadline', () => {
    vi.useFakeTimers();

    const sub = service.waitUntilSettled('COURSE_1', 42).subscribe();
    http.expectOne(`${BASE}/sessions/42`).flush(wireSession({ status: 'PENDING_HOLD' }));
    sub.unsubscribe();
    vi.advanceTimersByTime(5000);
    http.expectNone(`${BASE}/sessions/42`);

    let failed: unknown;
    service.waitUntilSettled('COURSE_1', 42, { pollIntervalMs: 1000, timeoutMs: 2000 }).subscribe({
      error: (err: unknown) => {
        failed = err;
      },
    });

    http.expectOne(`${BASE}/sessions/42`).flush(wireSession({ status: 'PENDING_HOLD' }));
    vi.advanceTimersByTime(1000);
    http.expectOne(`${BASE}/sessions/42`).flush(wireSession({ status: 'PENDING_HOLD' }));
    vi.advanceTimersByTime(1000);
    http.expectOne(`${BASE}/sessions/42`).flush(wireSession({ status: 'PENDING_HOLD' }));

    expect(failed).toBeInstanceOf(Error);
  });
});
