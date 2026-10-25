import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';

import calls from '../testing/credits/admin-calls.json';
import history from '../testing/credits/admin-history.json';
import { AdminCreditHistoryQuery } from './admin-ai-credit.models';
import {
  AdminAiCreditCursorStore,
  isCreditAccessDenied,
  sameCreditQuery,
} from './admin-ai-credit-cursor.store';

const MOVEMENTS: AdminCreditHistoryQuery = {
  courseCohortId: history.course_cohort_id,
  studentId: history.student_id,
  view: 'MOVEMENTS',
};
const RESERVATIONS: AdminCreditHistoryQuery = { ...MOVEMENTS, view: 'RESERVATIONS' };
const OTHER_STUDENT = '33333333-3333-4333-8333-333333333333';

/** A page of the history fixture, as the wire sends it, with some fields replaced. */
function historyPage(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...history, ...overrides };
}

describe('AdminAiCreditCursorStore', () => {
  let store: InstanceType<typeof AdminAiCreditCursorStore>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        AdminAiCreditCursorStore,
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    store = TestBed.inject(AdminAiCreditCursorStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify({ ignoreCancelled: true }));

  function tick(): void {
    TestBed.inject(ApplicationRef).tick();
  }

  async function settle(): Promise<void> {
    await TestBed.inject(ApplicationRef).whenStable();
    tick();
  }

  function expectHistory(): TestRequest {
    return http.expectOne(request => request.url.endsWith('/credits/history'));
  }

  function expectCalls(): TestRequest {
    return http.expectOne(request => request.url.endsWith('/consumption/calls'));
  }

  it('walks the pages with the opaque cursor, repeats no row and stops only at a null cursor', async () => {
    const list = store.history('MOVEMENTS');
    list.setQuery(MOVEMENTS);
    tick();
    const first = expectHistory();
    expect(first.request.params.has('cursor')).toBe(false);
    // An empty page with a cursor is not the end of the history.
    first.flush(historyPage({ items: [], next_cursor: 'opaque/+' }));
    await settle();
    expect(list.items()).toEqual([]);
    expect(list.nextCursor()).toBe('opaque/+');

    list.more();
    tick();
    const second = expectHistory();
    expect(second.request.params.get('cursor')).toBe('opaque/+');
    second.flush(historyPage({ items: history.items.slice(0, 2), next_cursor: 'last' }));
    await settle();

    list.more();
    tick();
    expectHistory().flush(historyPage());
    await settle();

    expect(list.items().map(item => item.id)).toEqual(history.items.map(item => item.id));
    expect(list.nextCursor()).toBeNull();
    expect(list.asOf()).toBe(history.as_of);

    list.more();
    tick();
    http.expectNone(request => request.url.endsWith('/credits/history'));
  });

  it('keeps each view with its own cursor and rows', async () => {
    store.history('MOVEMENTS').setQuery(MOVEMENTS);
    tick();
    expectHistory().flush(historyPage({ next_cursor: 'movements-next' }));
    await settle();

    store.history('RESERVATIONS').setQuery(RESERVATIONS);
    tick();
    const reservations = expectHistory();
    expect(reservations.request.params.get('view')).toBe('RESERVATIONS');
    expect(reservations.request.params.has('cursor')).toBe(false);
    reservations.flush(historyPage({ view: 'RESERVATIONS', items: [], next_cursor: null }));
    await settle();

    expect(store.history('MOVEMENTS').items()).toHaveLength(history.items.length);
    expect(store.history('MOVEMENTS').nextCursor()).toBe('movements-next');
    expect(store.history('RESERVATIONS').items()).toEqual([]);
    expect(store.history('EVENTS').asOf()).toBeNull();
    http.expectNone(request => request.url.endsWith('/credits/history'));
  });

  it('never adds a page of another account or view', async () => {
    const list = store.history('MOVEMENTS');
    list.setQuery(MOVEMENTS);
    tick();
    expectHistory().flush(historyPage({ student_id: OTHER_STUDENT }));
    await settle();
    expect(list.items()).toEqual([]);
    expect(list.asOf()).toBeNull();

    list.refresh();
    tick();
    expectHistory().flush(historyPage({ view: 'EVENTS' }));
    await settle();
    expect(list.items()).toEqual([]);
  });

  it.each([
    { ...MOVEMENTS, studentId: OTHER_STUDENT },
    { ...MOVEMENTS, courseCohortId: OTHER_STUDENT },
    { ...MOVEMENTS, from: '2026-10-01', to: '2026-10-25' },
    { ...MOVEMENTS, attemptId: '44444444-4444-4444-8444-444444444444' },
  ])('starts again from the first page when the query changes: %j', async query => {
    const list = store.history('MOVEMENTS');
    list.setQuery(MOVEMENTS);
    tick();
    expectHistory().flush(historyPage({ next_cursor: 'next' }));
    await settle();
    list.more();
    tick();
    expectHistory().flush(historyPage({ items: [], next_cursor: null }));
    await settle();

    list.setQuery(query);
    expect(list.items()).toEqual([]);
    expect(list.nextCursor()).toBeNull();
    expect(list.isQuery(query)).toBe(true);
    expect(list.isQuery(MOVEMENTS)).toBe(false);
    tick();
    const request = expectHistory();
    expect(request.request.params.has('cursor')).toBe(false);
    expect(request.request.params.get('student_id')).toBe(query.studentId);
    request.flush(
      historyPage({ student_id: query.studentId, course_cohort_id: query.courseCohortId }),
    );
    await settle();
    expect(list.items()).toHaveLength(history.items.length);
  });

  it('does not read again when the same query is set', async () => {
    const list = store.history('MOVEMENTS');
    list.setQuery(MOVEMENTS);
    tick();
    expectHistory().flush(historyPage());
    await settle();
    list.setQuery({ ...MOVEMENTS });
    tick();
    http.expectNone(request => request.url.endsWith('/credits/history'));
    expect(list.items()).toHaveLength(history.items.length);
  });

  it('drops every row when the query is cleared', async () => {
    const list = store.history('MOVEMENTS');
    list.setQuery(MOVEMENTS);
    tick();
    expectHistory().flush(historyPage());
    await settle();
    list.setQuery(undefined);
    tick();
    expect(list.items()).toEqual([]);
    expect(list.asOf()).toBeNull();
    http.expectNone(request => request.url.endsWith('/credits/history'));
  });

  it.each([401, 403])('hides the rows already loaded after a %i', async status => {
    const list = store.history('MOVEMENTS');
    list.setQuery(MOVEMENTS);
    tick();
    expectHistory().flush(historyPage({ next_cursor: 'next' }));
    await settle();
    list.more();
    tick();
    expectHistory().flush({ status }, { status, statusText: 'Denied' });
    await settle();
    expect(list.denied()).toBe(true);
    expect(list.items()).toEqual([]);
  });

  it('starts from the first page when a retry follows a 422 (a stale cursor)', async () => {
    const list = store.history('MOVEMENTS');
    list.setQuery(MOVEMENTS);
    tick();
    expectHistory().flush(historyPage({ next_cursor: 'stale' }));
    await settle();
    list.more();
    tick();
    expectHistory().flush({ status: 422 }, { status: 422, statusText: 'Invalid' });
    await settle();
    expect(list.denied()).toBe(false);

    list.retry();
    tick();
    const request = expectHistory();
    expect(request.request.params.has('cursor')).toBe(false);
    request.flush(historyPage());
    await settle();
    expect(list.items()).toHaveLength(history.items.length);
    expect(list.error()).toBeUndefined();
  });

  it('reads the same page again when a retry follows a 503', async () => {
    const list = store.history('MOVEMENTS');
    list.setQuery(MOVEMENTS);
    tick();
    expectHistory().flush(historyPage({ items: history.items.slice(0, 1), next_cursor: 'next' }));
    await settle();
    list.more();
    tick();
    expectHistory().flush({ status: 503 }, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(list.items()).toHaveLength(1);

    list.more();
    tick();
    http.expectNone(request => request.url.endsWith('/credits/history'));

    list.retry();
    tick();
    const request = expectHistory();
    expect(request.request.params.get('cursor')).toBe('next');
    request.flush(historyPage({ items: history.items.slice(1), next_cursor: null }));
    await settle();
    expect(list.items()).toHaveLength(history.items.length);
  });

  it('starts a new walk of the cursors on refresh', async () => {
    const list = store.history('MOVEMENTS');
    list.setQuery(MOVEMENTS);
    tick();
    expectHistory().flush(historyPage({ items: history.items.slice(0, 1), next_cursor: 'next' }));
    await settle();
    list.more();
    tick();
    expectHistory().flush(historyPage({ items: history.items.slice(1), next_cursor: null }));
    await settle();

    list.refresh();
    expect(list.items()).toEqual([]);
    tick();
    const request = expectHistory();
    expect(request.request.params.has('cursor')).toBe(false);
    request.flush(historyPage({ items: history.items.slice(0, 1), next_cursor: 'next' }));
    await settle();
    expect(list.items()).toHaveLength(1);

    // Refreshing the first page reads it again too.
    list.refresh();
    tick();
    expectHistory().flush(historyPage());
    await settle();
    expect(list.items()).toHaveLength(history.items.length);
  });

  it('loads the attempts with their own cursor, apart from the history', async () => {
    store.calls.setQuery({
      courseCohortId: MOVEMENTS.courseCohortId,
      financialStudentId: MOVEMENTS.studentId,
    });
    tick();
    expectCalls().flush({ ...calls, next_cursor: 'calls-next' });
    await settle();
    expect(store.calls.items().map(item => item.attemptId)).toEqual(
      calls.items.map(item => item.attempt_id),
    );

    store.calls.more();
    tick();
    const next = expectCalls();
    expect(next.request.params.get('cursor')).toBe('calls-next');
    next.flush(calls);
    await settle();
    expect(store.calls.items()).toHaveLength(calls.items.length);
    expect(store.calls.nextCursor()).toBeNull();
    expect(store.history('MOVEMENTS').asOf()).toBeNull();
  });
});

describe('sameCreditQuery', () => {
  it('compares field by field, ignoring key order and missing keys set to undefined', () => {
    const reordered: AdminCreditHistoryQuery = {
      view: MOVEMENTS.view,
      studentId: MOVEMENTS.studentId,
      courseCohortId: MOVEMENTS.courseCohortId,
    };
    expect(sameCreditQuery(MOVEMENTS, reordered)).toBe(true);
    expect(sameCreditQuery(MOVEMENTS, { ...MOVEMENTS, from: undefined })).toBe(true);
    expect(sameCreditQuery(MOVEMENTS, RESERVATIONS)).toBe(false);
    expect(sameCreditQuery(MOVEMENTS, undefined)).toBe(false);
    expect(sameCreditQuery(undefined, undefined)).toBe(true);
  });
});

describe('isCreditAccessDenied', () => {
  it.each([
    [401, true],
    [403, true],
    [422, false],
    [503, false],
    [0, false],
  ])('a %i denies the access: %s', (status, denied) => {
    expect(isCreditAccessDenied(new HttpErrorResponse({ status }))).toBe(denied);
  });

  it('does not deny without a failure', () => {
    expect(isCreditAccessDenied(undefined)).toBe(false);
  });
});
