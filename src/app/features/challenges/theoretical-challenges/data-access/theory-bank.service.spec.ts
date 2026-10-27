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
    const { context: _first, ...first } = bankPageRequest({ page: 0, size: 10 });
    expect(first).toEqual({ url: '/theoretical-challenge/items', params: { page: 0, size: 10 } });
    const { context: _filtered, ...filtered } = bankPageRequest({
      type: 'NUMERIC',
      page: 2,
      size: 50,
    });
    expect(filtered).toEqual({
      url: '/theoretical-challenge/items',
      params: { page: 2, size: 50, type: 'NUMERIC' },
    });
  });

  it('lists the bank without the global toast, since every screen shows a failed listing', () => {
    expect(bankPageRequest({ page: 0, size: 10 }).context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('asks for nothing until the bank page says how many questions fit', () => {
    const service = TestBed.inject(TheoryBankService);
    const listing = resourceCallbacks[0];

    expect(listing()).toBeUndefined();
    service.setPageSize(6);

    expect(service.pageSizeMeasured()).toBe(true);
    expect(listing().params).toEqual({ page: 0, size: 6 });
  });

  it('lists the first page of every type until a filter or another page is chosen', () => {
    const service = TestBed.inject(TheoryBankService);
    service.setPageSize(8);
    const listing = resourceCallbacks[0];

    expect(service.selectedType()).toBeUndefined();
    expect(service.currentPage()).toBe(0);
    // The bank page measured eight rows.
    expect(listing().params).toEqual({ page: 0, size: 8 });

    service.goToPage(2);
    expect(service.currentPage()).toBe(2);
    expect(listing().params).toEqual({ page: 2, size: 8 });
  });

  it('goes back to the first page when the type filter changes', () => {
    const service = TestBed.inject(TheoryBankService);
    service.setPageSize(8);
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
    service.setPageSize(8);
    service.setPageSize(8);
    service.setPageSize(8);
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

  it('asks for as many questions as fit, keeping in sight the first one listed', () => {
    const service = TestBed.inject(TheoryBankService);
    const listing = resourceCallbacks[0];
    service.goToPage(2);

    service.setPageSize(5);

    // Page 3 of 8 starts at the 17th question, which is on page 4 of 5.
    expect(service.currentPage()).toBe(3);
    expect(listing().params).toEqual({ page: 3, size: 5 });

    service.setPageSize(500);
    expect(service.pageSize()).toBe(50);
    service.setPageSize(0);
    expect(service.pageSize()).toBe(1);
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
    expect(httpStub.get).toHaveBeenCalledWith('/theoretical-challenge/items/42', expect.anything());
    const getOptions = httpStub.get.mock.calls.at(-1)?.[1] as { context: HttpContext };
    expect(getOptions.context.get(SKIP_ERROR_TOAST)).toBe(true);

    service.createItem(request, 'course-1').subscribe();
    expect(httpStub.post).toHaveBeenCalledWith(
      '/theoretical-challenge/items',
      request,
      expect.anything(),
    );
    const createOptions = httpStub.post.mock.calls.at(-1)?.[2] as {
      params: Record<string, string>;
      context: HttpContext;
    };
    expect(createOptions.params).toEqual({ cohortId: 'course-1' });
    expect(createOptions.context.get(SKIP_ERROR_TOAST)).toBe(true);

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
    expect(httpStub.delete).toHaveBeenCalledWith(
      '/theoretical-challenge/items/42',
      expect.anything(),
    );
    // The bank page and the editor explain a failed deletion with their own message.
    const deleteOptions = httpStub.delete.mock.calls.at(-1)?.[1] as { context: HttpContext };
    expect(deleteOptions.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('reads every page of a filter without the global toast, since the drawer shows it', () => {
    const service = TestBed.inject(TheoryBankService);
    httpStub.get.mockReturnValueOnce(of({ content: [], totalPages: 1 }));

    service.fetchAll({ category: 'NONE' }).subscribe();

    const options = httpStub.get.mock.calls.at(-1)?.[1] as { context: HttpContext };
    expect(options.context.get(SKIP_ERROR_TOAST)).toBe(true);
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
