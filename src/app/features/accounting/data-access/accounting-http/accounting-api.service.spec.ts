import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';

import {
  AccountingApiService,
  AccountingStudentRef,
  historyParams,
  pageParams,
} from './accounting-api.service';
import { ACCOUNTING_ENDPOINTS } from './accounting-endpoints';

describe('ACCOUNTING_ENDPOINTS', () => {
  it('builds course-scoped paths under /accounting, encoding the ids', () => {
    expect(ACCOUNTING_ENDPOINTS.myAccount('c-1')).toBe('/accounting/courses/c-1/accounts/me');
    expect(ACCOUNTING_ENDPOINTS.myItems('c 1')).toBe('/accounting/courses/c%201/accounts/me/items');
    expect(ACCOUNTING_ENDPOINTS.studentEquipSummary('c-1', 's-1')).toBe(
      '/accounting/courses/c-1/accounts/s-1/equip-summary',
    );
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

  it('sends the whole equipment selection with a PUT', async () => {
    const result = firstValueFrom(api.replaceMyEquippedItems('c-1', ['i-1', 'i-2']));

    const request = http.expectOne('/api/accounting/courses/c-1/accounts/me/items/equipped');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ itemInstanceIds: ['i-1', 'i-2'] });
    request.flush({ equipped: ['i-1', 'i-2'], unequipped: [], rejected: [] });

    expect((await result).equipped).toEqual(['i-1', 'i-2']);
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

  it('reads the own coin holds through the gateway path', async () => {
    const holds = TestBed.runInInjectionContext(() => api.myCoinHoldsResource(() => 'c-1'));
    TestBed.tick();

    http.expectOne('/api/accounting/courses/c-1/accounts/me/coin-holds').flush({ activeHolds: [] });
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();

    expect(holds.value()).toEqual({ activeHolds: [] });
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

  it('puts the complete selection in snake_case and reads the answer in camelCase', async () => {
    const result = firstValueFrom(api.replaceMyEquipment('c-1', ['i-1', 'i-2']));

    const req = http.expectOne('/api/accounting/courses/c-1/accounts/me/items/equipped');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ item_instance_ids: ['i-1', 'i-2'] });
    req.flush({
      equipped: ['i-1'],
      unequipped: [],
      rejected: [{ item_instance_id: 'i-2', reason: 'ITEM_NOT_AVAILABLE' }],
    });

    expect(await result).toEqual({
      equipped: ['i-1'],
      unequipped: [],
      rejected: [{ itemInstanceId: 'i-2', reason: 'ITEM_NOT_AVAILABLE' }],
    });
  });

  it('sends an empty selection to unequip everything', () => {
    api.replaceMyEquipment('c-1', []).subscribe();

    const req = http.expectOne('/api/accounting/courses/c-1/accounts/me/items/equipped');
    expect(req.request.body).toEqual({ item_instance_ids: [] });
    req.flush({ equipped: [], unequipped: ['i-1'], rejected: [] });
  });
});
