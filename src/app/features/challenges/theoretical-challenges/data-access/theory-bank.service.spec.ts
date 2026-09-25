import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../../core/http';

import { isTheoryItemType } from './theory-bank.models';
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
  };

  beforeEach(() => {
    resourceCallbacks.length = 0;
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
});
