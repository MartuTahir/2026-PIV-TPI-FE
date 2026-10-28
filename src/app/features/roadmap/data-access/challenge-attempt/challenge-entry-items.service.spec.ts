import { TestBed } from '@angular/core/testing';
import { NEVER, firstValueFrom, of, throwError } from 'rxjs';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import type { BackendInventoryItem } from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import {
  ChallengeEntryItemsService,
  ENTRY_ITEMS_TIMEOUT_MS,
} from './challenge-entry-items.service';

function unit(
  id: string,
  scope: BackendInventoryItem['applicableChallengeScope'],
  status: BackendInventoryItem['status'] = 'EQUIPPED',
): BackendInventoryItem {
  return {
    itemInstanceId: id,
    itemName: `Item ${id}`,
    itemType: 'SHIELD',
    itemEffect: `EFFECT_${id}`,
    applicableChallengeScope: scope,
    status,
    createdDatetime: '2026-10-19T10:00:00Z',
    remainingUses: 1,
  };
}

describe('ChallengeEntryItemsService', () => {
  let getMyItems: ReturnType<typeof vi.fn>;
  let service: ChallengeEntryItemsService;

  beforeEach(() => {
    getMyItems = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: AccountingApiService, useValue: { getMyItems } }],
    });
    service = TestBed.inject(ChallengeEntryItemsService);
  });

  afterEach(() => vi.useRealTimers());

  it('names the equipped units the challenge type would reserve', async () => {
    getMyItems.mockReturnValue(
      of({
        items: [
          unit('p', 'PRACTICAL_ONLY'),
          unit('t', 'THEORETICAL_ONLY'),
          unit('a', 'ALL', 'AVAILABLE'),
        ],
      }),
    );

    const items = await firstValueFrom(service.forChallenge('c-1', 'theoretical-challenge'));

    expect(getMyItems).toHaveBeenCalledWith('c-1');
    expect(items).toEqual([
      {
        itemInstanceId: 't',
        itemName: 'Item t',
        itemEffect: 'EFFECT_t',
        art: { kind: 'shield', tier: 1 },
      },
    ]);
  });

  it('yields none when Accounting fails, so the attempt is not held back', async () => {
    getMyItems.mockReturnValue(throwError(() => new Error('down')));

    await expect(
      firstValueFrom(service.forChallenge('c-1', 'practical-challenge')),
    ).resolves.toEqual([]);
  });

  it('yields none when Accounting is too slow', async () => {
    vi.useFakeTimers();
    getMyItems.mockReturnValue(NEVER);

    const items = firstValueFrom(service.forChallenge('c-1', 'practical-challenge'));
    vi.advanceTimersByTime(ENTRY_ITEMS_TIMEOUT_MS);

    await expect(items).resolves.toEqual([]);
  });
});
