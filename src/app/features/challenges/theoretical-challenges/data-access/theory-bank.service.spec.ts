import { HttpContext, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { HttpGenericService } from '../../../../core/http';

import { isTheoryItemType, TheoryItemRequest } from './theory-bank.models';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import {
  ITEMS_PATH,
  THEORETICAL_CHALLENGE_API_PATH,
  TheoryBankService,
  bankPageRequest,
} from './theory-bank.service';

describe('TheoryBankService', () => {
  const resourceCallbacks: (() => HttpResourceRequest)[] = [];

  const httpStub = {
    resource: (urlOrRequestFn: () => HttpResourceRequest): object => {
      resourceCallbacks.push(urlOrRequestFn);
      return {};
    },
    get: vi.fn().mockReturnValue(of({ itemId: 1 })),
    post: vi.fn().mockReturnValue(of({ itemId: 1 })),
    put: vi.fn().mockReturnValue(of({ itemId: 1 })),
    delete: vi.fn().mockReturnValue(of(undefined)),
  };

  beforeEach(() => {
    resourceCallbacks.length = 0;
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  it('routes through the gateway prefix of the service, not an /api/v1 alias', () => {
    expect(THEORETICAL_CHALLENGE_API_PATH).toBe('/theoretical-challenge');
    expect(ITEMS_PATH).toBe('/theoretical-challenge/items');
  });

  it('asks the backend for one page, and only sends the type when there is a filter', () => {
    expect(bankPageRequest({ page: 0, size: 10 })).toEqual({
      url: '/theoretical-challenge/items',
      params: { page: 0, size: 10 },
    });
    expect(bankPageRequest({ type: 'NUMERIC', page: 2, size: 50 })).toEqual({
      url: '/theoretical-challenge/items',
      params: { page: 2, size: 50, type: 'NUMERIC' },
    });
  });

  it('lists the first page of every type until a filter or another page is chosen', () => {
    const service = TestBed.inject(TheoryBankService);
    const listing = resourceCallbacks[0];

    expect(service.selectedType()).toBeUndefined();
    expect(service.currentPage()).toBe(0);
    // Eight rows fit the bank page without scrolling.
    expect(listing().params).toEqual({ page: 0, size: 8 });

    service.goToPage(2);
    expect(service.currentPage()).toBe(2);
    expect(listing().params).toEqual({ page: 2, size: 8 });
  });

  it('goes back to the first page when the type filter changes', () => {
    const service = TestBed.inject(TheoryBankService);
    const listing = resourceCallbacks[0];
    service.goToPage(3);

    service.filterByType('TRUE_FALSE');
    expect(service.selectedType()).toBe('TRUE_FALSE');
    expect(listing().params).toEqual({ page: 0, size: 8, type: 'TRUE_FALSE' });

    service.goToPage(1);
    service.filterByType(undefined);
    expect(listing().params).toEqual({ page: 0, size: 8 });
  });

  it('sends the search trimmed and cut to what the backend accepts, and the order as field,dir', () => {
    expect(
      bankPageRequest({
        page: 0,
        size: 10,
        q: '  encapsulamiento  ',
        sort: { field: 'statement', direction: 'asc' },
      }).params,
    ).toEqual({ page: 0, size: 10, q: 'encapsulamiento', sort: 'statement,asc' });

    const longSearch = `${'a'.repeat(100)}bbb`;
    expect(bankPageRequest({ page: 0, size: 10, q: longSearch }).params).toEqual({
      page: 0,
      size: 10,
      q: 'a'.repeat(100),
    });
  });

  it('leaves a blank search out of the request', () => {
    expect(bankPageRequest({ page: 0, size: 10, q: '   ' }).params).toEqual({ page: 0, size: 10 });
  });

  it('searches and orders from the first page, keeping the type filter', () => {
    const service = TestBed.inject(TheoryBankService);
    const listing = resourceCallbacks[0];
    service.filterByType('ORDERING');
    service.goToPage(2);

    service.searchStatements('  pila ');
    expect(service.search()).toBe('pila');
    expect(listing().params).toEqual({ page: 0, size: 8, type: 'ORDERING', q: 'pila' });

    service.goToPage(1);
    service.sortBy({ field: 'updated_at', direction: 'desc' });
    expect(service.sort()).toEqual({ field: 'updated_at', direction: 'desc' });
    expect(listing().params).toEqual({
      page: 0,
      size: 8,
      type: 'ORDERING',
      q: 'pila',
      sort: 'updated_at,desc',
    });

    service.sortBy(undefined);
    service.searchStatements('');
    expect(listing().params).toEqual({ page: 0, size: 8, type: 'ORDERING' });
  });

  it('asks for the counts of the summary only once the bank page shows it', () => {
    const service = TestBed.inject(TheoryBankService);
    // The listing first, then the total and the uncategorized count.
    const [, total, uncategorized] = resourceCallbacks;

    // Shared with the quiz composer, which shows no summary: no request there.
    expect(total()).toBeUndefined();
    expect(uncategorized()).toBeUndefined();

    service.useCourse('course-1');
    service.showSummary();

    expect(total()).toEqual({
      url: ITEMS_PATH,
      params: { page: 0, size: 1, cohortId: 'course-1' },
    });
    expect(uncategorized()).toEqual({
      url: ITEMS_PATH,
      params: { page: 0, size: 1, cohortId: 'course-1', uncategorized: 'true' },
    });
  });

  it('ignores a negative page', () => {
    const service = TestBed.inject(TheoryBankService);
    service.goToPage(1);

    service.goToPage(-1);

    expect(service.currentPage()).toBe(1);
  });

  it('recognizes only the question types the service defines', () => {
    expect(isTheoryItemType('MULTIPLE_CHOICE')).toBe(true);
    expect(isTheoryItemType('RANDOM_MATCHING')).toBe(true);
    expect(isTheoryItemType('ALL')).toBe(false);
    expect(isTheoryItemType('multiple_choice')).toBe(false);
  });

  it('performs CRUD mutations through HttpGenericService', () => {
    const service = TestBed.inject(TheoryBankService);
    const request: TheoryItemRequest = {
      statement: 'Test statement',
      type: 'MULTIPLE_CHOICE',
      payload: { options: ['A', 'B'] },
      criterion: { correctIndex: 0 },
    };

    service.getItem(42).subscribe();
    expect(httpStub.get).toHaveBeenCalledWith('/theoretical-challenge/items/42');

    service.createItem(request, 'course-1').subscribe();
    expect(httpStub.post).toHaveBeenCalledWith('/theoretical-challenge/items', request, {
      params: { cohortId: 'course-1' },
    });

    service.updateItem(42, request).subscribe();
    expect(httpStub.put).toHaveBeenCalledWith(
      '/theoretical-challenge/items/42',
      request,
      expect.anything(),
    );
    // HU51: the page explains the failure, so the global toast must not repeat it.
    const putOptions = httpStub.put.mock.calls.at(-1)?.[2] as { context: HttpContext };
    expect(putOptions.context.get(SKIP_ERROR_TOAST)).toBe(true);

    service.previewImpact(42, request).subscribe();
    expect(httpStub.post).toHaveBeenCalledWith(
      '/theoretical-challenge/items/42/impact',
      request,
      expect.anything(),
    );
    // Each request carries its own context: a 503 retry mark on one must not reach the next.
    const previewOptions = httpStub.post.mock.calls.at(-1)?.[2] as { context: HttpContext };
    expect(previewOptions.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(previewOptions.context).not.toBe(putOptions.context);

    service.deleteItem(42).subscribe();
    expect(httpStub.delete).toHaveBeenCalledWith('/theoretical-challenge/items/42');
  });

  it('resets filters and page to default values', () => {
    const service = TestBed.inject(TheoryBankService);
    service.filterByType('TRUE_FALSE');
    service.goToPage(3);
    service.searchStatements('algoritmo');
    service.sortBy({ field: 'statement', direction: 'asc' });

    service.resetFilters();

    expect(service.selectedType()).toBeUndefined();
    expect(service.currentPage()).toBe(0);
    expect(service.search()).toBe('');
    expect(service.sort()).toBeUndefined();
  });
});
