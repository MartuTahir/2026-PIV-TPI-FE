import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { StaffEconomyService, type SalesRead } from './staff-economy.service';

describe('StaffEconomyService', () => {
  let service: StaffEconomyService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptorsFromDi()), provideHttpClientTesting()],
    });
    service = TestBed.inject(StaffEconomyService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks the manual adjustments by their two types', () => {
    TestBed.runInInjectionContext(() =>
      service.movementsResource(() => ({ courseId: 'c1', window: {}, filter: 'manual' })),
    );
    TestBed.tick();
    const { request } = http.expectOne(r => r.url.endsWith('/economy/movements'));
    expect(request.params.getAll('movement_type')).toEqual([
      'MANUAL_GRANT_CREDIT',
      'MANUAL_GRANT_DEBIT',
    ]);
  });

  it('asks the policy of the adjustments quietly, for the course', () => {
    TestBed.runInInjectionContext(() => service.coinGrantPolicyResource(() => 'c/1'));
    TestBed.tick();
    const request = http.expectOne(r => r.url.endsWith('/coin-grants/policy'));
    expect(request.request.url).toContain('/accounting/courses/c%2F1/coin-grants/policy');
    request.flush({});
  });

  it('sends the filter, the window and every student as repeated params', () => {
    const resource = TestBed.runInInjectionContext(() =>
      service.movementsResource(() => ({
        courseId: 'c/1',
        window: { from: '2026-10-01T03:00:00.000Z' },
        filter: 'goal',
        studentIds: ['a', 'b'],
      })),
    );
    TestBed.tick();
    const { request } = http.expectOne(r => r.url.endsWith('/economy/movements'));
    expect(request.params.get('size')).toBe('100');
    expect(request.url).toContain('/accounting/courses/c%2F1/economy/movements');
    expect(request.params.getAll('movement_type')).toEqual([
      'COLLECTIVE_PURCHASE_DEBIT',
      'COLLECTIVE_FORFEIT_DEBIT',
      // What the goal gave, so the row says it.
      'ACQUIRED',
      'LIFE_PURCHASE_CREDIT',
    ]);
    expect(request.params.getAll('student_id')).toEqual(['a', 'b']);
    expect(request.params.get('from')).toBe('2026-10-01T03:00:00.000Z');
    expect(request.params.has('to')).toBe(false);
    expect(request.params.get('page')).toBe('0');
    expect(request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    resource.destroy();
  });

  it('reads every page of the period into one list', async () => {
    const row = (id: string): object => ({
      resource: 'COINS',
      studentId: 's1',
      coins: { id },
      lives: null,
      item: null,
      requestedByRole: null,
    });
    const resource = TestBed.runInInjectionContext(() =>
      service.movementsResource(() => ({ courseId: 'c1', window: {}, filter: 'all' })),
    );
    TestBed.tick();
    http
      .expectOne(r => r.url.endsWith('/economy/movements') && r.params.get('page') === '0')
      .flush({ content: [row('a')], page: 0, size: 100, totalElements: 2, totalPages: 2 });
    http
      .expectOne(r => r.url.endsWith('/economy/movements') && r.params.get('page') === '1')
      .flush({ content: [row('b')], page: 1, size: 100, totalElements: 2, totalPages: 2 });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.content.length).toBe(2);
    expect(resource.value()?.totalElements).toBe(2);
    resource.destroy();
  });

  it('stays idle without a query', () => {
    const resource = TestBed.runInInjectionContext(() =>
      service.movementsResource(() => undefined),
    );
    TestBed.tick();
    http.expectNone(r => r.url.endsWith('/economy/movements'));
    resource.destroy();
  });

  it('reads the sales of the course in one query, by order, with their kind', () => {
    let read: SalesRead | undefined;
    service
      .sales('c1', { from: '2026-10-09', to: '2026-10-13' })
      .subscribe(value => (read = value));

    const sales = http.expectOne(r => r.url.endsWith('/sales/history'));
    expect(sales.request.params.has('student_id')).toBe(false);
    expect(sales.request.params.get('from')).toBe('2026-10-09');
    sales.flush({
      content: [{ orderRef: 'ORDER-1', orderKind: 'CHEST', itemName: 'Cofre', units: 1 }],
    });

    expect(read?.byOrder.get('order-1')?.itemName).toBe('Cofre');
    expect(read?.byOrder.get('order-1')?.orderKind).toBe('CHEST');
    expect(read?.cut).toBe(false);
  });

  it('says when the sales of the window are more than a read takes', () => {
    let read: SalesRead | undefined;
    service
      .sales('c1', { from: '2026-10-09', to: '2026-10-13' })
      .subscribe(value => (read = value));
    http
      .expectOne(r => r.url.endsWith('/sales/history'))
      .flush({
        content: [{ orderRef: 'ORDER-1', orderKind: 'DIRECT', itemName: 'Escudo', units: 1 }],
        page: { totalPages: 1, totalElements: 2500 },
      });
    expect(read?.cut).toBe(true);
  });

  it('fails when Mercado fails, so the screen can say the chests may read as purchases', () => {
    let failed = false;
    service.sales('c1', { from: '2026-10-09', to: '2026-10-13' }).subscribe({
      error: () => (failed = true),
    });
    http
      .expectOne(r => r.url.endsWith('/sales/history'))
      .flush({}, { status: 503, statusText: 'Unavailable' });
    expect(failed).toBe(true);
  });
});
