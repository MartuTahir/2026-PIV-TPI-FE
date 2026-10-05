import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { HttpInventoryAdapter, InventoryApiError } from './inventory-http.adapter';
import type { InventoryItemView, InventoryView } from './inventory.models';

function item(): InventoryItemView {
  return {
    itemInstanceId: '11111111-1111-1111-1111-111111111111',
    catalogItemId: 'SHIELD-001',
    itemName: 'Escudo x2',
    itemType: 'SHIELD',
    itemEffect: 'Reduce el daño del desafío',
    applicableChallengeScope: 'ALL',
    status: 'EQUIPPED',
    maxCharges: 2,
    remainingUses: 2,
  };
}

function view(): InventoryView {
  return {
    courseId: 'c1',
    studentId: 's1',
    currentLives: 3,
    reservedLives: 0,
    freeLives: 3,
    availableBalance: 100,
    items: [],
    stale: false,
    retrievedAt: '2026-01-01T00:00:00Z',
    notice: null,
  };
}

describe('HttpInventoryAdapter', () => {
  let adapter: HttpInventoryAdapter;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), HttpInventoryAdapter],
    });
    adapter = TestBed.inject(HttpInventoryAdapter);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('maps the response to InventoryView (bare record)', () => {
    const payload = view();
    let result: InventoryView | undefined;
    adapter.getInventory('c1').subscribe(v => (result = v));
    const req = httpMock.expectOne('/api/roadmap/courses/c1/inventory');
    expect(req.request.method).toBe('GET');
    req.flush(payload);
    expect(result?.studentId).toBe('s1');
    expect(result?.courseId).toBe('c1');
    expect(result?.items).toEqual([]);
  });

  it('unwraps the ApiResponse envelope the backend actually sends', () => {
    const payload = {
      data: { ...view(), items: [item()] },
      message: null,
      success: true,
      timestamp: '2026-09-26T12:00:00Z',
    };
    let result: InventoryView | undefined;
    adapter.getInventory('c1').subscribe(v => (result = v));
    const req = httpMock.expectOne('/api/roadmap/courses/c1/inventory');
    req.flush(payload);
    expect(result?.studentId).toBe('s1');
    expect(result?.courseId).toBe('c1');
    expect(result?.currentLives).toBe(3);
    expect(result?.items.length).toBe(1);
    expect(result?.items[0]?.catalogItemId).toBe('SHIELD-001');
    expect(result?.items[0]?.status).toBe('EQUIPPED');
  });

  it('maps stale/notice/retrievedAt', () => {
    const payload: InventoryView = {
      ...view(),
      stale: true,
      notice: 'Accounting no respondió',
      retrievedAt: '2026-09-26T12:00:00Z',
    };
    let result: InventoryView | undefined;
    adapter.getInventory('c1').subscribe(v => (result = v));
    const req = httpMock.expectOne('/api/roadmap/courses/c1/inventory');
    req.flush(payload);
    expect(result?.stale).toBe(true);
    expect(result?.notice).toBe('Accounting no respondió');
    expect(result?.retrievedAt).toBe('2026-09-26T12:00:00Z');
  });

  it('throws InventoryApiError for 403 student.not-enrolled', () => {
    let error: InventoryApiError | undefined;
    adapter.getInventory('c1').subscribe({
      error: (e: unknown) => {
        error = e as InventoryApiError;
      },
    });
    const req = httpMock.expectOne('/api/roadmap/courses/c1/inventory');
    const problem = {
      type: 'https://tpi.utn.frc/errors/student.not-enrolled',
      title: 'Student not enrolled',
      status: 403,
      detail: 'Student not enrolled in course',
    };
    req.flush(problem, { status: 403, statusText: 'Forbidden' });
    expect(error).toBeDefined();
    expect(error?.status).toBe(403);
    expect(error?.code).toBe('student.not-enrolled');
  });

  it('throws InventoryApiError for 503 inventory.items-unavailable', () => {
    let error: InventoryApiError | undefined;
    adapter.getInventory('c1').subscribe({
      error: (e: unknown) => {
        error = e as InventoryApiError;
      },
    });
    const req = httpMock.expectOne('/api/roadmap/courses/c1/inventory');
    const problem = {
      type: 'https://tpi.utn.frc/errors/inventory.items-unavailable',
      title: 'Inventory unavailable',
      status: 503,
      detail: 'Accounting did not answer',
    };
    req.flush(problem, { status: 503, statusText: 'Service Unavailable' });
    expect(error).toBeDefined();
    expect(error?.status).toBe(503);
    expect(error?.code).toBe('inventory.items-unavailable');
  });

  it('only makes GET requests', () => {
    adapter.getInventory('c1').subscribe();
    const req = httpMock.expectOne('/api/roadmap/courses/c1/inventory');
    expect(req.request.method).toBe('GET');
    req.flush(view());
  });
});
