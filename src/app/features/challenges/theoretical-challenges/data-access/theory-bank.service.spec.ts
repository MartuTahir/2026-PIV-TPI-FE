import { HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { HttpGenericService } from '../../../../core/http';

import { isTheoryItemType, TheoryItemRequest } from './theory-bank.models';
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
    expect(listing().params).toEqual({ page: 0, size: 10 });

    service.goToPage(2);
    expect(service.currentPage()).toBe(2);
    expect(listing().params).toEqual({ page: 2, size: 10 });
  });

  it('goes back to the first page when the type filter changes', () => {
    const service = TestBed.inject(TheoryBankService);
    const listing = resourceCallbacks[0];
    service.goToPage(3);

    service.filterByType('TRUE_FALSE');
    expect(service.selectedType()).toBe('TRUE_FALSE');
    expect(listing().params).toEqual({ page: 0, size: 10, type: 'TRUE_FALSE' });

    service.goToPage(1);
    service.filterByType(undefined);
    expect(listing().params).toEqual({ page: 0, size: 10 });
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
      itemType: 'MULTIPLE_CHOICE',
      payload: { options: ['A', 'B'] },
      criterion: { correctIndex: 0 },
    };

    service.getItem(42).subscribe();
    expect(httpStub.get).toHaveBeenCalledWith('/theoretical-challenge/items/42');

    service.createItem(request).subscribe();
    expect(httpStub.post).toHaveBeenCalledWith('/theoretical-challenge/items', request);

    service.updateItem(42, request).subscribe();
    expect(httpStub.put).toHaveBeenCalledWith('/theoretical-challenge/items/42', request);

    service.deleteItem(42).subscribe();
    expect(httpStub.delete).toHaveBeenCalledWith('/theoretical-challenge/items/42');
  });
});
