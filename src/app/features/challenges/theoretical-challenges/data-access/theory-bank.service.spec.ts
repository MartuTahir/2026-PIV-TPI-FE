import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { HttpGenericService } from '../../../../core/http';

import { isTheoryItemType, TheoryItemRequest } from './theory-bank.models';
import {
  THEORETICAL_CHALLENGE_API_PATH,
  TheoryBankService,
  itemsEndpoint,
} from './theory-bank.service';

describe('TheoryBankService', () => {
  const resourceCallbacks: (() => string | undefined)[] = [];

  const httpStub = {
    resource: (urlOrRequestFn: () => string | undefined): object => {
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
    expect(itemsEndpoint()).toBe('/theoretical-challenge/items');
    expect(itemsEndpoint('NUMERIC')).toBe('/theoretical-challenge/items?type=NUMERIC');
  });

  it('lists every type until a filter is applied, and re-targets the listing when it changes', () => {
    const service = TestBed.inject(TheoryBankService);
    const listing = resourceCallbacks[0];

    expect(service.selectedType()).toBeUndefined();
    expect(listing()).toBe('/theoretical-challenge/items');

    service.filterByType('TRUE_FALSE');
    expect(service.selectedType()).toBe('TRUE_FALSE');
    expect(listing()).toBe('/theoretical-challenge/items?type=TRUE_FALSE');

    service.filterByType(undefined);
    expect(listing()).toBe('/theoretical-challenge/items');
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
