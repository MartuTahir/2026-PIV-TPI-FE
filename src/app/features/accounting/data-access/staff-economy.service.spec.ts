import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { StaffEconomyService } from './staff-economy.service';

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

  it('sends the filter, the window and every student as repeated params', () => {
    const resource = TestBed.runInInjectionContext(() =>
      service.movementsResource(() => ({
        courseId: 'c/1',
        window: { from: '2026-10-01T03:00:00.000Z' },
        filter: 'goal',
        studentIds: ['a', 'b'],
        page: 2,
        size: 10,
      })),
    );
    TestBed.tick();
    const { request } = http.expectOne(r => r.url.endsWith('/economy/movements'));
    expect(request.url).toContain('/accounting/courses/c%2F1/economy/movements');
    expect(request.params.getAll('movement_type')).toEqual([
      'COLLECTIVE_PURCHASE_DEBIT',
      'COLLECTIVE_FORFEIT_DEBIT',
    ]);
    expect(request.params.getAll('student_id')).toEqual(['a', 'b']);
    expect(request.params.get('from')).toBe('2026-10-01T03:00:00.000Z');
    expect(request.params.has('to')).toBe(false);
    expect(request.params.get('page')).toBe('2');
    expect(request.context.get(SKIP_ERROR_TOAST)).toBe(true);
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

  it('maps each purchase by its order, and does without a student whose sales failed', () => {
    let found: ReadonlyMap<string, { itemName?: string | null }> | undefined;
    service
      .purchases('c1', [
        { studentId: 's1', from: '2026-10-09', to: '2026-10-13' },
        { studentId: 's2', from: '2026-10-09', to: '2026-10-13' },
      ])
      .subscribe(value => (found = value));

    const [ok, failed] = http.match(r => r.url.endsWith('/sales/history'));
    expect(ok.request.params.get('student_id')).toBe('s1');
    ok.flush({ content: [{ orderRef: 'ORDER-1', itemName: 'Escudo', units: 2 }] });
    failed.flush({}, { status: 503, statusText: 'Unavailable' });

    expect(found?.get('order-1')?.itemName).toBe('Escudo');
    expect(found?.size).toBe(1);
  });

  it('asks Mercado nothing when the page has no direct purchase', () => {
    let found: ReadonlyMap<string, unknown> | undefined;
    service.purchases('c1', []).subscribe(value => (found = value));
    http.expectNone(r => r.url.endsWith('/sales/history'));
    expect(found?.size).toBe(0);
  });
});
