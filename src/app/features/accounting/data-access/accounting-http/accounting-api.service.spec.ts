import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { Router } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, ResourceRef, WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';
import { expect, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { SKIP_ERROR_TOAST, authInterceptor } from '../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { BackendCoinsMovement, BackendHistoryPage } from './backend-accounting.dto';
import { MAX_PAGES_PER_READ } from '../read-all-pages';

import {
  AccountingApiService,
  AccountingHistoryQuery,
  AccountingStudentRef,
  historyParams,
  pageParams,
} from './accounting-api.service';
import { ACCOUNTING_ENDPOINTS } from './accounting-endpoints';

describe('ACCOUNTING_ENDPOINTS', () => {
  it('builds course-scoped paths under /accounting, encoding the ids', () => {
    expect(ACCOUNTING_ENDPOINTS.myAccount('c-1')).toBe('/accounting/courses/c-1/accounts/me');
    expect(ACCOUNTING_ENDPOINTS.myItems('c 1')).toBe('/accounting/courses/c%201/accounts/me/items');
    expect(ACCOUNTING_ENDPOINTS.myEquippedItems('c-1')).toBe(
      '/accounting/courses/c-1/accounts/me/items/equipped',
    );
  });
});

describe('pageParams', () => {
  it('only sends page and size, when set', () => {
    expect(pageParams({})).toEqual({});
    expect(pageParams({ page: 2, size: 5 })).toEqual({ page: 2, size: 5 });
  });
});

describe('historyParams', () => {
  it('only sends the values that were set', () => {
    expect(historyParams({ courseId: 'c-1' })).toEqual({});
    expect(
      historyParams({ courseId: 'c-1', page: 0, size: 10, from: '2026-01-01T00:00:00Z' }),
    ).toEqual({ page: 0, size: 10, from: '2026-01-01T00:00:00Z' });
  });
});

describe('AccountingApiService', () => {
  let api: AccountingApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AccountingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the own account through the gateway path', async () => {
    const result = firstValueFrom(api.getMyAccount('c-1'));

    http.expectOne('/api/accounting/courses/c-1/accounts/me').flush({ availableBalance: 10 });

    expect((await result).availableBalance).toBe(10);
  });

  it('reads the own items through the gateway path', async () => {
    const result = firstValueFrom(api.getMyItems('c-1'));

    http.expectOne('/api/accounting/courses/c-1/accounts/me/items').flush({ items: [] });

    expect((await result).items).toEqual([]);
  });

  it('queries a staff account only once the student is known', () => {
    const ref = signal<AccountingStudentRef | undefined>(undefined);
    const account = TestBed.runInInjectionContext(() => api.studentAccountResource(ref));

    TestBed.tick();
    http.expectNone(() => true);

    ref.set({ courseId: 'c-1', studentId: 's-1' });
    TestBed.tick();
    http.expectOne('/api/accounting/courses/c-1/accounts/s-1').flush({ currentLives: 3 });

    expect(account.error()).toBeUndefined();
  });

  it('sends page, size and time window to a staff movements history', () => {
    TestBed.runInInjectionContext(() =>
      api.studentCoinsMovementsResource(() => ({
        courseId: 'c-1',
        studentId: 's-1',
        page: 1,
        size: 10,
        from: '2026-01-01T00:00:00Z',
      })),
    );
    TestBed.tick();

    const req = http.expectOne(
      r => r.url === '/api/accounting/courses/c-1/accounts/s-1/coins-movements',
    );
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('size')).toBe('10');
    expect(req.request.params.get('from')).toBe('2026-01-01T00:00:00Z');
    req.flush({ content: [], page: 1, size: 10, totalElements: 0, totalPages: 0 });
  });

  it('pages the staff item history without a time window', () => {
    TestBed.runInInjectionContext(() =>
      api.studentItemsHistoryResource(() => ({ courseId: 'c-1', studentId: 's-1', page: 0 })),
    );
    TestBed.tick();

    const req = http.expectOne(
      r => r.url === '/api/accounting/courses/c-1/accounts/s-1/items-history',
    );
    expect(req.request.params.keys()).toEqual(['page']);
    req.flush({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  });
});

describe('AccountingApiService equipment selection on the wire', () => {
  let api: AccountingApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(AccountingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('puts each instance with its row in snake_case and reads the answer in camelCase', async () => {
    const result = firstValueFrom(
      api.replaceMyEquipment('c-1', [
        { itemInstanceId: 'i-1', row: 'PRACTICAL' },
        { itemInstanceId: 'i-2', row: 'EXERCISES_ONLY' },
      ]),
    );

    const req = http.expectOne('/api/accounting/courses/c-1/accounts/me/items/equipped');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      items: [
        { item_instance_id: 'i-1', row: 'PRACTICAL' },
        { item_instance_id: 'i-2', row: 'EXERCISES_ONLY' },
      ],
    });
    req.flush({
      equipped: ['i-1'],
      items: [{ item_instance_id: 'i-1', row: 'PRACTICAL' }],
      unequipped: [],
      rejected: [
        {
          item_instance_id: 'i-2',
          reason: 'ROW_NOT_ALLOWED',
          code: 'ACCOUNTING_ITEM_ROW_NOT_ALLOWED',
        },
      ],
    });

    expect(await result).toEqual({
      equipped: ['i-1'],
      items: [{ itemInstanceId: 'i-1', row: 'PRACTICAL' }],
      unequipped: [],
      rejected: [
        {
          itemInstanceId: 'i-2',
          reason: 'ROW_NOT_ALLOWED',
          code: 'ACCOUNTING_ITEM_ROW_NOT_ALLOWED',
        },
      ],
    });
  });

  it('never sends the old body without rows', () => {
    api.replaceMyEquipment('c-1', [{ itemInstanceId: 'i-1', row: 'THEORETICAL' }]).subscribe();

    const req = http.expectOne('/api/accounting/courses/c-1/accounts/me/items/equipped');
    expect(Object.keys(req.request.body as object)).toEqual(['items']);
    req.flush({ equipped: ['i-1'], items: [], unequipped: [], rejected: [] });
  });

  it('sends an empty selection to unequip everything', () => {
    api.replaceMyEquipment('c-1', []).subscribe();

    const req = http.expectOne('/api/accounting/courses/c-1/accounts/me/items/equipped');
    expect(req.request.body).toEqual({ items: [] });
    req.flush({ equipped: [], items: [], unequipped: ['i-1'], rejected: [] });
  });
});

describe('AccountingApiService failures with the problem+json contract', () => {
  let api: AccountingApiService;
  let http: HttpTestingController;
  const toast = { error: vi.fn() };

  /** An Accounting error once it answers `application/problem+json` (tpi-accounting#247). */
  const accountingProblem = {
    type: 'about:blank',
    title: 'Not Found',
    status: 404,
    detail: 'Account not found for student s-1',
    instance: '/accounting/courses/c-1/accounts/me',
    code: 'ACCOUNTING_ACCOUNT_NOT_FOUND',
    request_id: 'req-1',
  };
  const fail = (url: string): void =>
    http
      .expectOne(r => r.url === url)
      .flush(accountingProblem, {
        status: 404,
        statusText: 'Not Found',
        headers: { 'Content-Type': 'application/problem+json' },
      });

  beforeEach(() => {
    toast.error.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { clearLocalSession: vi.fn() } },
        { provide: Router, useValue: { navigate: vi.fn(), navigateByUrl: vi.fn(), url: '/x' } },
        { provide: ToastService, useValue: toast },
      ],
    });
    api = TestBed.inject(AccountingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lets the screen explain a failed call without a global toast', async () => {
    const calls = [
      firstValueFrom(api.getMyAccount('c-1')).catch((error: unknown) => error),
      firstValueFrom(api.getMyItems('c-1')).catch((error: unknown) => error),
      firstValueFrom(
        api.replaceMyEquipment('c-1', [{ itemInstanceId: 'i-1', row: 'PRACTICAL' }]),
      ).catch((error: unknown) => error),
    ];
    fail('/api/accounting/courses/c-1/accounts/me');
    fail('/api/accounting/courses/c-1/accounts/me/items');
    fail('/api/accounting/courses/c-1/accounts/me/items/equipped');

    for (const error of await Promise.all(calls)) {
      expect(error).toBeInstanceOf(ApiError);
    }
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('keeps the signal-based reads quiet too', async () => {
    const items = TestBed.runInInjectionContext(() => api.myItemsResource(() => 'c-1'));
    const history = TestBed.runInInjectionContext(() =>
      api.studentCoinsMovementsResource(() => ({ courseId: 'c-1', studentId: 's-1' })),
    );
    TestBed.tick();

    fail('/api/accounting/courses/c-1/accounts/me/items');
    fail('/api/accounting/courses/c-1/accounts/s-1/coins-movements');
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();

    expect(items.error()).toBeDefined();
    expect(history.error()).toBeDefined();
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe('AccountingApiService own movements over several pages', () => {
  const COINS_URL = '/api/accounting/courses/c-1/accounts/me/coins-movements';
  let api: AccountingApiService;
  let http: HttpTestingController;

  /** A page of `count` coins movements numbered from `first`, out of `total` in the ledger. */
  const coinsPage = (
    page: number,
    first: number,
    count: number,
    total: number,
    pages: number,
  ): BackendHistoryPage<{ id: string }> => ({
    content: Array.from({ length: count }, (_, i) => ({ id: `m-${first + i}` })),
    page,
    size: 100,
    totalElements: total,
    totalPages: pages,
  });
  const pageNumber = (req: {
    request: { params: { get(name: string): string | null } };
  }): string | null => req.request.params.get('page');
  const ids = (
    value: { content: { id?: string }[] } | undefined,
  ): (string | undefined)[] | undefined => value?.content.map(m => m.id);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AccountingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const coins = (
    query = signal<AccountingHistoryQuery | undefined>({ courseId: 'c-1', size: 100 }),
  ): {
    query: WritableSignal<AccountingHistoryQuery | undefined>;
    resource: ResourceRef<BackendHistoryPage<BackendCoinsMovement> | undefined>;
  } => ({
    query,
    resource: TestBed.runInInjectionContext(() => api.myCoinsMovementsResource(query)),
  });

  it('stays idle until there is a query', () => {
    coins(signal(undefined));

    TestBed.tick();

    http.expectNone(() => true);
  });

  it('asks only the first page when the ledger fits in it', async () => {
    const { resource } = coins();
    TestBed.tick();

    http.expectOne(r => r.url === COINS_URL).flush(coinsPage(0, 1, 3, 3, 1));
    await TestBed.inject(ApplicationRef).whenStable();

    expect(ids(resource.value())).toEqual(['m-1', 'm-2', 'm-3']);
    expect(resource.value()?.totalElements).toBe(3);
  });

  it('reads the remaining pages once the first one tells how many there are, merged in order', async () => {
    const { resource } = coins();
    TestBed.tick();

    http.expectOne(r => r.url === COINS_URL).flush(coinsPage(0, 1, 2, 5, 3));
    const later = http.match(r => r.url === COINS_URL);
    expect(later.map(pageNumber)).toEqual(['1', '2']);
    // Answered out of order on purpose: the merge keeps the page order, not the arrival order.
    later[1].flush(coinsPage(2, 5, 1, 5, 3));
    later[0].flush(coinsPage(1, 3, 2, 5, 3));
    await TestBed.inject(ApplicationRef).whenStable();

    expect(ids(resource.value())).toEqual(['m-1', 'm-2', 'm-3', 'm-4', 'm-5']);
    expect(resource.value()?.totalElements).toBe(5);
    expect(resource.isLoading()).toBe(false);
  });

  it('stops at the cap and leaves the ledger visibly cut', async () => {
    const { resource } = coins();
    TestBed.tick();

    http.expectOne(r => r.url === COINS_URL).flush(coinsPage(0, 1, 100, 1500, 15));
    const later = http.match(r => r.url === COINS_URL);
    expect(later).toHaveLength(MAX_PAGES_PER_READ - 1);
    later.forEach((req, i) => req.flush(coinsPage(i + 1, (i + 1) * 100 + 1, 100, 1500, 15)));
    await TestBed.inject(ApplicationRef).whenStable();

    const content = resource.value()?.content ?? [];
    const totalElements = resource.value()?.totalElements ?? 0;
    expect(content).toHaveLength(MAX_PAGES_PER_READ * 100);
    expect(totalElements).toBeGreaterThan(content.length);
  });

  it('fails as a whole when a later page fails, instead of showing partial data', async () => {
    const { resource } = coins();
    TestBed.tick();

    http.expectOne(r => r.url === COINS_URL).flush(coinsPage(0, 1, 2, 4, 2));
    http.expectOne(r => r.url === COINS_URL).flush({}, { status: 500, statusText: 'Server Error' });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.error()).toBeTruthy();
    expect(resource.hasValue()).toBe(false);
  });

  it('reads again from the first page when the query changes', async () => {
    const { query, resource } = coins();
    TestBed.tick();
    http.expectOne(r => r.url === COINS_URL).flush(coinsPage(0, 1, 1, 1, 1));
    await TestBed.inject(ApplicationRef).whenStable();

    query.set({ courseId: 'c-1', size: 100, from: '2026-01-01T00:00:00Z' });
    TestBed.tick();
    const again = http.expectOne(r => r.url === COINS_URL);

    expect(pageNumber(again)).toBe('0');
    expect(again.request.params.get('from')).toBe('2026-01-01T00:00:00Z');
    again.flush(coinsPage(0, 7, 1, 1, 1));
    await TestBed.inject(ApplicationRef).whenStable();
    expect(ids(resource.value())).toEqual(['m-7']);
  });

  it('drops a row that moved to the next page because a new one was created meanwhile', async () => {
    const { resource } = coins();
    TestBed.tick();

    http.expectOne(r => r.url === COINS_URL).flush(coinsPage(0, 1, 2, 4, 2));
    // m-2 is the last row of page 0 and, after a creation in between, the first of page 1.
    http.expectOne(r => r.url === COINS_URL).flush(coinsPage(1, 2, 2, 4, 2));
    await TestBed.inject(ApplicationRef).whenStable();

    expect(ids(resource.value())).toEqual(['m-1', 'm-2', 'm-3']);
    // The row pushed past the last page is missing: the screen reads it as a cut ledger.
    expect(resource.value()?.totalElements).toBe(4);
  });

  it('reads a single page when the backend sends no page count', async () => {
    const { resource } = coins();
    TestBed.tick();

    http.expectOne(r => r.url === COINS_URL).flush({ content: [{ id: 'm-1' }], totalElements: 1 });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(ids(resource.value())).toEqual(['m-1']);
    http.expectNone(() => true);
  });

  it('drops the pages of a query that changed while they were in flight', async () => {
    const { query, resource } = coins();
    TestBed.tick();
    http.expectOne(r => r.url === COINS_URL).flush(coinsPage(0, 1, 2, 4, 2));
    const stale = http.expectOne(r => r.url === COINS_URL);

    query.set({ courseId: 'c-1', size: 100, from: '2026-01-01T00:00:00Z' });
    TestBed.tick();

    expect(stale.cancelled).toBe(true);
    http.expectOne(r => r.url === COINS_URL).flush(coinsPage(0, 9, 1, 1, 1));
    await TestBed.inject(ApplicationRef).whenStable();
    expect(ids(resource.value())).toEqual(['m-9']);
  });

  it('reads every page again on reload', async () => {
    const { resource } = coins();
    TestBed.tick();
    http.expectOne(r => r.url === COINS_URL).flush(coinsPage(0, 1, 2, 4, 2));
    http.expectOne(r => r.url === COINS_URL).flush(coinsPage(1, 3, 2, 4, 2));
    await TestBed.inject(ApplicationRef).whenStable();

    resource.reload();
    TestBed.tick();

    const first = http.expectOne(r => r.url === COINS_URL);
    expect(pageNumber(first)).toBe('0');
    first.flush(coinsPage(0, 1, 2, 4, 2));
    expect(pageNumber(http.expectOne(r => r.url === COINS_URL))).toBe('1');
  });

  it('answers one page that no longer claims the size or page count of a single request', async () => {
    const { resource } = coins();
    TestBed.tick();

    http.expectOne(r => r.url === COINS_URL).flush(coinsPage(0, 1, 2, 3, 2));
    http.expectOne(r => r.url === COINS_URL).flush(coinsPage(1, 3, 1, 3, 2));
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()).toMatchObject({ size: 3, totalPages: 1, totalElements: 3 });
  });

  it('reads the item ledger the same way, without the error toast', async () => {
    const resource = TestBed.runInInjectionContext(() =>
      api.myItemsMovementsResource(() => ({ courseId: 'c-1', size: 100 })),
    );
    TestBed.tick();

    const first = http.expectOne(
      r => r.url === '/api/accounting/courses/c-1/accounts/me/items-movements',
    );
    expect(first.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    first.flush({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()?.content).toEqual([]);
  });

  it('reads the lives ledger the same way, without the error toast', async () => {
    const resource = TestBed.runInInjectionContext(() =>
      api.myLivesMovementsResource(() => ({ courseId: 'c-1', size: 100 })),
    );
    TestBed.tick();

    const first = http.expectOne(
      r => r.url === '/api/accounting/courses/c-1/accounts/me/lives-movements',
    );
    expect(first.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    first.flush({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()?.content).toEqual([]);
  });
});
