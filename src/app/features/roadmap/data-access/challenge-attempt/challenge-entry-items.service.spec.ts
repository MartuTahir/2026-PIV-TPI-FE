import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NEVER, firstValueFrom, of, throwError } from 'rxjs';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import type { BackendInventoryItem } from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import {
  ChallengeEntryItemsService,
  ENTRY_ITEMS_TIMEOUT_MS,
} from './challenge-entry-items.service';

function unit(
  id: string,
  row: BackendInventoryItem['equippedRow'],
  status: BackendInventoryItem['status'] = 'EQUIPPED',
): BackendInventoryItem {
  return {
    itemInstanceId: id,
    itemName: `Item ${id}`,
    itemType: 'SHIELD',
    itemEffect: `EFFECT_${id}`,
    equippedRow: row,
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
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        HttpGenericService,
        { provide: AccountingApiService, useValue: { getMyItems } },
      ],
    });
    service = TestBed.inject(ChallengeEntryItemsService);
  });

  afterEach(() => vi.useRealTimers());

  it('names the units the challenge type would reserve, by the backpack row they are in', async () => {
    getMyItems.mockReturnValue(
      of({
        items: [unit('p', 'PRACTICAL'), unit('t', 'THEORETICAL'), unit('a', null, 'AVAILABLE')],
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

  it('draws each unit with the icon the professor chose in Mercado', async () => {
    getMyItems.mockReturnValue(
      of({ items: [{ ...unit('t', 'THEORETICAL'), iconShape: 3, iconVariant: 'amber' }] }),
    );

    const items = await firstValueFrom(service.forChallenge('c-1', 'theoretical-challenge'));

    expect(items?.[0]?.art).toEqual({ kind: 'shield', tier: 3, variant: 'amber' });
  });

  it('says it could not read the items when Accounting fails, without holding the attempt', async () => {
    getMyItems.mockReturnValue(throwError(() => new Error('down')));

    await expect(
      firstValueFrom(service.forChallenge('c-1', 'practical-challenge')),
    ).resolves.toBeNull();
  });

  it('says it could not read the items when Accounting is too slow', async () => {
    vi.useFakeTimers();
    getMyItems.mockReturnValue(NEVER);

    const items = firstValueFrom(service.forChallenge('c-1', 'practical-challenge'));
    vi.advanceTimersByTime(ENTRY_ITEMS_TIMEOUT_MS);

    await expect(items).resolves.toBeNull();
  });

  describe('an attempt already open', () => {
    // The app's case converter turns the Motor's snake_case into these keys.
    const page = (challengeId: string, courseId = 'c-1'): object => ({
      content: [{ challengeId, courseId }],
    });

    function answer(http: HttpTestingController, started: object, provisioning: object): void {
      http
        .expectOne(
          req =>
            req.url.includes('attempts/me') &&
            req.url.includes('status=STARTED') &&
            req.url.includes('size=48'),
        )
        .flush(started);
      http
        .expectOne(
          req =>
            req.url.includes('attempts/me') &&
            req.url.includes('status=PROVISIONING') &&
            req.url.includes('size=48'),
        )
        .flush(provisioning);
    }

    it('is found among the own open attempts of the same course', async () => {
      const http = TestBed.inject(HttpTestingController);
      const open = firstValueFrom(service.hasOpenAttempt('c-1', 'chal-1'));

      answer(http, { content: [] }, page('chal-1'));

      await expect(open).resolves.toBe(true);
    });

    it('is not one of another challenge or course', async () => {
      const http = TestBed.inject(HttpTestingController);
      const open = firstValueFrom(service.hasOpenAttempt('c-1', 'chal-1'));

      answer(http, page('chal-2'), page('chal-1', 'c-2'));

      await expect(open).resolves.toBe(false);
    });

    it('is taken as none when the Motor fails, so the student is asked as usual', async () => {
      const http = TestBed.inject(HttpTestingController);
      const open = firstValueFrom(service.hasOpenAttempt('c-1', 'chal-1'));

      http
        .expectOne(req => req.url.includes('status=STARTED'))
        .flush(null, { status: 500, statusText: 'Server Error' });
      http.expectOne(req => req.url.includes('status=PROVISIONING')).flush({ content: [] });

      await expect(open).resolves.toBe(false);
    });
  });
});
