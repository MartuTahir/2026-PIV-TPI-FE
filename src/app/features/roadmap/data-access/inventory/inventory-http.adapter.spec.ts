import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { throwError } from 'rxjs';
import { it, vi } from 'vitest';
import { SKIP_ERROR_TOAST } from '../../../../core/http/http-context-tokens';
import { HttpGenericService } from '../../../../core/http/http-generic.service';
import { ApiError } from '../../../../core/models/problem-details.model';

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

  it('cancels an obsolete course read, clears a disabled query and supports retry', async () => {
    const course = signal<string | undefined>(undefined);
    const query = TestBed.runInInjectionContext(() => adapter.inventoryResource(course));
    TestBed.tick();
    httpMock.expectNone('/api/roadmap/courses/c1/inventory');
    course.set('c1');
    TestBed.tick();
    const oldRead = httpMock.expectOne('/api/roadmap/courses/c1/inventory');
    // The inventory page shows a failed read as its own callout: no global toast on top.
    expect(oldRead.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    course.set('c2');
    TestBed.tick();
    expect(oldRead.cancelled).toBe(true);
    httpMock
      .expectOne('/api/roadmap/courses/c2/inventory')
      .flush({ data: { ...view(), courseId: 'c2' }, success: true, timestamp: '' });
    await Promise.resolve();
    expect(query.value()?.courseId).toBe('c2');
    query.reload();
    TestBed.tick();
    httpMock.expectOne('/api/roadmap/courses/c2/inventory').flush(view());
    await Promise.resolve();
    course.set(undefined);
    TestBed.tick();
    expect(query.hasValue()).toBe(false);
  });

  it.each([
    [403, 'not-enrolled'],
    [503, 'unavailable'],
  ] as const)(
    'preserves status %s when the shared interceptor wraps the failure',
    (status, kind) => {
      const wrapped = new ApiError(
        {
          type: 'about:blank',
          title: '',
          status,
          detail: 'SQL secret',
          instance: '',
          requestId: '',
          code: 'SERVICE_UNAVAILABLE',
        },
        null,
      );
      vi.spyOn(TestBed.inject(HttpGenericService), 'get').mockReturnValue(
        throwError(() => wrapped),
      );
      let failure: InventoryApiError | undefined;
      adapter
        .getInventory('c1')
        .subscribe({ error: (error: InventoryApiError) => (failure = error) });
      expect(failure?.status).toBe(status);
      expect(failure?.kind).toBe(kind);
      expect(failure?.message).not.toContain('SQL');
    },
  );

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

  it('classifies 403 as not-enrolled even though the backend sends type=about:blank', () => {
    let error: InventoryApiError | undefined;
    adapter.getInventory('c1').subscribe({
      error: (e: unknown) => {
        error = e as InventoryApiError;
      },
    });
    const req = httpMock.expectOne('/api/roadmap/courses/c1/inventory');
    // ProblemDetail.forStatus() leaves `type` at about:blank, exactly like the backend.
    const problem = {
      type: 'about:blank',
      title: 'Forbidden',
      status: 403,
      detail: 'Student not enrolled in course',
    };
    req.flush(problem, { status: 403, statusText: 'Forbidden' });
    expect(error).toBeInstanceOf(InventoryApiError);
    expect(error?.status).toBe(403);
    expect(error?.kind).toBe('not-enrolled');
    expect(error?.message).toBe('Inventory could not be loaded');
  });

  it('classifies 503 as unavailable even though the backend sends type=about:blank', () => {
    let error: InventoryApiError | undefined;
    adapter.getInventory('c1').subscribe({
      error: (e: unknown) => {
        error = e as InventoryApiError;
      },
    });
    const req = httpMock.expectOne('/api/roadmap/courses/c1/inventory');
    const problem = {
      type: 'about:blank',
      title: 'Service Unavailable',
      status: 503,
      detail: 'El proveedor de inventario no respondió',
    };
    req.flush(problem, { status: 503, statusText: 'Service Unavailable' });
    expect(error).toBeInstanceOf(InventoryApiError);
    expect(error?.status).toBe(503);
    expect(error?.kind).toBe('unavailable');
    expect(error?.message).toBe('Inventory could not be loaded');
  });

  it('falls back to unknown for any other status', () => {
    let error: InventoryApiError | undefined;
    adapter.getInventory('c1').subscribe({
      error: (e: unknown) => {
        error = e as InventoryApiError;
      },
    });
    const req = httpMock.expectOne('/api/roadmap/courses/c1/inventory');
    req.flush(
      { type: 'about:blank', title: 'Bad Request', status: 400, detail: 'courseId inválido' },
      { status: 400, statusText: 'Bad Request' },
    );
    expect(error?.status).toBe(400);
    expect(error?.kind).toBe('unknown');
  });

  it('falls back to unknown for a transport failure with status 0', () => {
    let error: InventoryApiError | undefined;
    adapter.getInventory('c1').subscribe({
      error: (e: unknown) => {
        error = e as InventoryApiError;
      },
    });
    const req = httpMock.expectOne('/api/roadmap/courses/c1/inventory');
    req.error(new ProgressEvent('error'));
    expect(error).toBeInstanceOf(InventoryApiError);
    expect(error?.status).toBe(0);
    expect(error?.kind).toBe('unknown');
  });

  it('only makes GET requests', () => {
    adapter.getInventory('c1').subscribe();
    const req = httpMock.expectOne('/api/roadmap/courses/c1/inventory');
    expect(req.request.method).toBe('GET');
    req.flush(view());
  });
});
