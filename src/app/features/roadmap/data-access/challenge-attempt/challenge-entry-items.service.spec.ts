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

  const INTRO_URL = '/api/engine-challenge/courses/c-1/challenges/chal-1/intro';

  /** Answers the intro read the entry check makes next to the inventory. */
  function answerIntro(itemsAllowed: boolean | null): void {
    TestBed.inject(HttpTestingController)
      .expectOne(req => req.url.endsWith(INTRO_URL) || req.url.endsWith(INTRO_URL.slice(4)))
      .flush({ itemsAllowed });
  }

  const entryOf = (id: string, effect = `EFFECT_${id}`): object => ({
    itemInstanceId: id,
    itemName: `Item ${id}`,
    itemEffect: effect,
    art: { kind: 'shield', tier: 1 },
  });

  it('names the units the challenge type would reserve, by the backpack row they are in', async () => {
    getMyItems.mockReturnValue(
      of({
        items: [unit('p', 'PRACTICAL'), unit('t', 'THEORETICAL'), unit('a', null, 'AVAILABLE')],
      }),
    );

    const entry = firstValueFrom(service.forChallenge('c-1', 'chal-1', 'theoretical-challenge'));
    answerIntro(true);

    expect(getMyItems).toHaveBeenCalledWith('c-1');
    expect(await entry).toEqual({ items: [entryOf('t')], blocked: [], acceptsItems: true });
  });

  it('draws each unit with the icon the professor chose in Mercado', async () => {
    getMyItems.mockReturnValue(
      of({ items: [{ ...unit('t', 'THEORETICAL'), iconShape: 3, iconVariant: 'amber' }] }),
    );

    const entry = firstValueFrom(service.forChallenge('c-1', 'chal-1', 'theoretical-challenge'));
    answerIntro(true);

    expect((await entry)?.items[0]?.art).toEqual({ kind: 'shield', tier: 3, variant: 'amber' });
  });

  it('marks every equipped unit as blocked when the challenge takes no items', async () => {
    getMyItems.mockReturnValue(
      of({ items: [unit('t', 'THEORETICAL'), unit('x', 'EXERCISES_ONLY')] }),
    );

    const entry = firstValueFrom(service.forChallenge('c-1', 'chal-1', 'theoretical-challenge'));
    answerIntro(false);

    expect(await entry).toEqual({
      items: [],
      blocked: [entryOf('t'), entryOf('x')],
      acceptsItems: false,
    });
  });

  it('blocks the units whose effect the node does not allow, with the Motor names of the effects', async () => {
    getMyItems.mockReturnValue(
      of({
        items: [
          { ...unit('s', 'THEORETICAL'), itemEffect: 'ABSORB_FAILURE' },
          { ...unit('x', 'THEORETICAL'), itemEffect: 'BOOST_XP' },
          { ...unit('c', 'EXERCISES_ONLY'), itemEffect: 'BOOST_COINS' },
        ],
      }),
    );

    // The node names the shield effect as the Motor does; the inventory calls it ABSORB_FAILURE.
    const entry = firstValueFrom(
      service.forChallenge('c-1', 'chal-1', 'theoretical-challenge', { nodeEffects: ['SHIELD'] }),
    );
    answerIntro(true);

    expect(await entry).toEqual({
      items: [entryOf('s', 'ABSORB_FAILURE')],
      blocked: [entryOf('x', 'BOOST_XP'), entryOf('c', 'BOOST_COINS')],
      acceptsItems: true,
    });
  });

  it('lists both units of one effect named by two aliases, as Accounting reserves both', async () => {
    getMyItems.mockReturnValue(
      of({
        items: [
          { ...unit('a', 'THEORETICAL'), itemEffect: 'XP_MULTIPLIER' },
          { ...unit('b', 'THEORETICAL'), itemEffect: 'BOOST_XP' },
        ],
      }),
    );

    const entry = firstValueFrom(service.forChallenge('c-1', 'chal-1', 'theoretical-challenge'));
    answerIntro(true);

    // Accounting's ChallengeItemSelector keeps one unit per exact effect code.
    expect((await entry)?.items).toHaveLength(2);
  });

  it('does not read the intro again when the screen already knows whether it takes items', async () => {
    getMyItems.mockReturnValue(of({ items: [unit('t', 'THEORETICAL')] }));

    const entry = await firstValueFrom(
      service.forChallenge('c-1', 'chal-1', 'theoretical-challenge', { itemsAllowed: false }),
    );

    TestBed.inject(HttpTestingController).expectNone(req => req.url.endsWith(INTRO_URL.slice(4)));
    expect(entry).toEqual({ items: [], blocked: [entryOf('t')], acceptsItems: false });
  });

  it('does not block a unit only because its row leaves it out, nor read the intro for it', async () => {
    getMyItems.mockReturnValue(of({ items: [unit('p', 'PRACTICAL')] }));

    const entry = await firstValueFrom(
      service.forChallenge('c-1', 'chal-1', 'theoretical-challenge'),
    );

    // No equipped unit would go in, so whether the challenge takes items does not matter.
    TestBed.inject(HttpTestingController).expectNone(req => req.url.includes('/intro'));
    expect(entry).toEqual({ items: [], blocked: [], acceptsItems: true });
  });

  it('tells that the challenge takes no item when its node allows none', async () => {
    getMyItems.mockReturnValue(of({ items: [unit('t', 'THEORETICAL')] }));

    const entry = firstValueFrom(
      service.forChallenge('c-1', 'chal-1', 'theoretical-challenge', { nodeEffects: [] }),
    );
    answerIntro(true);

    expect((await entry)?.acceptsItems).toBe(false);
  });

  describe('a node whose effects the screen does not know', () => {
    const ROADMAP_URL = '/roadmap/courses/c-1';
    const roadmapRead = (): ReturnType<HttpTestingController['expectOne']> =>
      TestBed.inject(HttpTestingController).expectOne(req => req.url.endsWith(ROADMAP_URL));
    const shieldAndXp = {
      items: [
        { ...unit('s', 'THEORETICAL'), itemEffect: 'ABSORB_FAILURE' },
        { ...unit('x', 'THEORETICAL'), itemEffect: 'BOOST_XP' },
      ],
    };

    it('reads them from the course roadmap, in a subsection too', async () => {
      getMyItems.mockReturnValue(of(shieldAndXp));

      const entry = firstValueFrom(
        service.forChallenge('c-1', 'chal-1', 'theoretical-challenge', {
          itemsAllowed: true,
          lookupNodeId: 'n-1',
        }),
      );
      roadmapRead().flush({
        data: {
          sections: [
            {
              nodes: [{ id: 'other', allowedItemEffects: [] }],
              subsections: [{ nodes: [{ id: 'n-1', allowedItemEffects: ['SHIELD'] }] }],
            },
          ],
        },
      });

      expect(await entry).toEqual({
        items: [entryOf('s', 'ABSORB_FAILURE')],
        blocked: [entryOf('x', 'BOOST_XP')],
        acceptsItems: true,
      });
    });

    it('blocks none when the roadmap cannot be read', async () => {
      getMyItems.mockReturnValue(of(shieldAndXp));

      const entry = firstValueFrom(
        service.forChallenge('c-1', 'chal-1', 'theoretical-challenge', {
          itemsAllowed: true,
          lookupNodeId: 'n-1',
        }),
      );
      roadmapRead().flush(null, { status: 409, statusText: 'Conflict' });

      expect((await entry)?.blocked).toEqual([]);
    });

    it('is not read when the screen passes the effects, nor when no unit would go in', async () => {
      getMyItems.mockReturnValue(of(shieldAndXp));
      await firstValueFrom(
        service.forChallenge('c-1', 'chal-1', 'theoretical-challenge', {
          itemsAllowed: true,
          nodeEffects: ['SHIELD'],
          lookupNodeId: 'n-1',
        }),
      );
      getMyItems.mockReturnValue(of({ items: [unit('p', 'PRACTICAL')] }));
      await firstValueFrom(
        service.forChallenge('c-1', 'chal-1', 'theoretical-challenge', {
          itemsAllowed: true,
          lookupNodeId: 'n-1',
        }),
      );

      TestBed.inject(HttpTestingController).expectNone(req => req.url.endsWith(ROADMAP_URL));
    });
  });

  it('keeps the items when the intro cannot be read, without blocking any', async () => {
    getMyItems.mockReturnValue(of({ items: [unit('t', 'THEORETICAL')] }));

    const entry = firstValueFrom(service.forChallenge('c-1', 'chal-1', 'theoretical-challenge'));
    TestBed.inject(HttpTestingController)
      .expectOne(req => req.url.includes('/intro'))
      .flush('down', { status: 503, statusText: 'Unavailable' });

    expect(await entry).toEqual({ items: [entryOf('t')], blocked: [], acceptsItems: true });
  });

  it('keeps the items when the intro is slow, so the inventory is not lost', async () => {
    vi.useFakeTimers();
    getMyItems.mockReturnValue(of({ items: [unit('t', 'THEORETICAL')] }));

    const entry = firstValueFrom(service.forChallenge('c-1', 'chal-1', 'theoretical-challenge'));
    vi.advanceTimersByTime(ENTRY_ITEMS_TIMEOUT_MS - 1);

    await expect(entry).resolves.toEqual({
      items: [entryOf('t')],
      blocked: [],
      acceptsItems: true,
    });
  });

  it('says it could not read the items when Accounting fails, without holding the attempt', async () => {
    getMyItems.mockReturnValue(throwError(() => new Error('down')));

    await expect(
      firstValueFrom(service.forChallenge('c-1', 'chal-1', 'practical-challenge')),
    ).resolves.toBeNull();
  });

  it('says it could not read the items when Accounting is too slow', async () => {
    vi.useFakeTimers();
    getMyItems.mockReturnValue(NEVER);

    const items = firstValueFrom(service.forChallenge('c-1', 'chal-1', 'practical-challenge'));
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
