import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import {
  CasinoSavedPlaysStore,
  MAX_SAVED_PLAYS_PER_GAME,
  fitRoulettePlay,
} from './casino-saved-plays.store';
import { RouletteConfig } from './casino.models';

const BASE = '/api/market/courses/COURSE_1/casino/me/saved-plays';

const ROULETTE_LIMITS: RouletteConfig = {
  minBuyIn: 10,
  maxBuyIn: 200,
  maxCashOut: 600,
  minBet: 5,
  maxBetPerSpin: 40,
  maxBetByType: { STRAIGHT: 15 },
  payoutByType: { STRAIGHT: 35, RED: 1, DOZEN: 2 },
};

const wirePlay = (id: number, name: string, updatedAt = '2026-11-20T15:00:00Z'): object => ({
  play_id: id,
  game: 'ROULETTE',
  name,
  payload: { bets: [{ type: 'RED', amount: 10 }] },
  version: 1,
  created_at: '2026-11-20T15:00:00Z',
  updated_at: updatedAt,
});

describe('fitRoulettePlay', () => {
  it('accepts valid bets within room limits and chip balance', () => {
    const result = fitRoulettePlay(
      [
        { type: 'STRAIGHT', selection: 17, amount: 10 },
        { type: 'DOZEN', selection: 2, amount: 15 },
        { type: 'RED', amount: 10 },
      ],
      ROULETTE_LIMITS,
      50,
    );
    expect(result).toEqual({ ok: true, totalStake: 35 });
  });

  it('rejects empty plays, disabled types and invalid selections', () => {
    expect(fitRoulettePlay([], ROULETTE_LIMITS, 50)).toEqual({
      ok: false,
      reason: 'empty',
      totalStake: 0,
    });
    expect(fitRoulettePlay([{ type: 'BLACK', amount: 10 }], ROULETTE_LIMITS, 50).reason).toBe(
      'typeDisabled',
    );
    expect(
      fitRoulettePlay([{ type: 'STRAIGHT', selection: 37, amount: 10 }], ROULETTE_LIMITS, 50)
        .reason,
    ).toBe('invalidSelection');
    expect(
      fitRoulettePlay([{ type: 'DOZEN', selection: 4, amount: 10 }], ROULETTE_LIMITS, 50).reason,
    ).toBe('invalidSelection');
    expect(
      fitRoulettePlay([{ type: 'RED', selection: 1, amount: 10 }], ROULETTE_LIMITS, 50).reason,
    ).toBe('invalidSelection');
  });

  it('rejects bets below minBet, above stacked type cap, above spin cap, or above chips', () => {
    expect(fitRoulettePlay([{ type: 'RED', amount: 2 }], ROULETTE_LIMITS, 50).reason).toBe(
      'belowMinBet',
    );
    expect(
      fitRoulettePlay(
        [
          { type: 'STRAIGHT', selection: 7, amount: 10 },
          { type: 'STRAIGHT', selection: 7, amount: 10 },
        ],
        ROULETTE_LIMITS,
        50,
      ).reason,
    ).toBe('aboveTypeCap');
    expect(
      fitRoulettePlay(
        [
          { type: 'RED', amount: 25 },
          { type: 'DOZEN', selection: 1, amount: 20 },
        ],
        ROULETTE_LIMITS,
        100,
      ).reason,
    ).toBe('aboveSpinCap');
    expect(fitRoulettePlay([{ type: 'RED', amount: 30 }], ROULETTE_LIMITS, 20).reason).toBe(
      'insufficientChips',
    );
  });
});

describe('CasinoSavedPlaysStore', () => {
  let store: CasinoSavedPlaysStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideSpanishI18n(),
      ],
    });
    store = TestBed.inject(CasinoSavedPlaysStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function settle(): Promise<void> {
    await TestBed.inject(ApplicationRef).whenStable();
  }

  it('loads plays for a course+game, validates locally, and saves/renames/removes', async () => {
    store.bind('COURSE_1', 'ROULETTE');
    TestBed.tick();
    http.expectOne(`${BASE}?game=ROULETTE`).flush([wirePlay(1, 'Docenas')]);
    await settle();

    expect(store.plays().map(p => p.name)).toEqual(['Docenas']);

    // Client-side validation blocks blank, >40 chars, and case-insensitive duplicates without HTTP.
    store.save('   ', { bets: [{ type: 'RED', amount: 5 }] });
    expect(store.error()).toContain('Escribí un nombre');
    store.save('a'.repeat(41), { bets: [{ type: 'RED', amount: 5 }] });
    expect(store.error()).toContain('40');
    store.save('docenas', { bets: [{ type: 'RED', amount: 5 }] });
    expect(store.error()).toContain('Ya tenés una jugada guardada');
    http.expectNone(BASE);

    // Valid save
    store.save('Pleno 17', { bets: [{ type: 'STRAIGHT', selection: 17, amount: 5 }] });
    const postReq = http.expectOne(BASE);
    expect(postReq.request.method).toBe('POST');
    postReq.flush(wirePlay(2, 'Pleno 17', '2026-11-20T16:00:00Z'));
    expect(store.plays().map(p => p.name)).toEqual(['Pleno 17', 'Docenas']);

    // Rename
    store.rename(2, 'Pleno favorito');
    const putReq = http.expectOne(`${BASE}/2`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toMatchObject({ name: 'Pleno favorito', version: 1 });
    putReq.flush(wirePlay(2, 'Pleno favorito', '2026-11-20T17:00:00Z'));
    expect(store.plays()[0].name).toBe('Pleno favorito');

    // Remove
    store.remove(1);
    const delReq = http.expectOne(`${BASE}/1`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null, { status: 204, statusText: 'No Content' });
    expect(store.plays().map(p => p.playId)).toEqual([2]);
  });

  it('blocks saving over 20 plays and reloads on not-found or version-conflict', async () => {
    store.bind('COURSE_1', 'ROULETTE');
    TestBed.tick();
    const full = Array.from({ length: MAX_SAVED_PLAYS_PER_GAME }, (_, i) =>
      wirePlay(i + 1, `Jugada ${i + 1}`),
    );
    http.expectOne(`${BASE}?game=ROULETTE`).flush(full);
    await settle();

    store.save('Otra más', { bets: [{ type: 'RED', amount: 5 }] });
    expect(store.error()).toContain('20');
    http.expectNone(BASE);

    // Version conflict triggers reload
    store.rename(1, 'Renombrada');
    http
      .expectOne(`${BASE}/1`)
      .flush(
        { type: 'https://tpi/problems/casino-version-conflict', status: 409 },
        { status: 409, statusText: 'Conflict' },
      );
    TestBed.tick();
    expect(store.error()).toContain('otro dispositivo');
    http.expectOne(`${BASE}?game=ROULETTE`).flush(full);
    await settle();

    // Not found triggers reload
    store.remove(1);
    http
      .expectOne(`${BASE}/1`)
      .flush(
        { type: 'https://tpi/problems/casino-saved-play-not-found', status: 404 },
        { status: 404, statusText: 'Not Found' },
      );
    TestBed.tick();
    expect(store.error()).toContain('ya no existe');
    http.expectOne(`${BASE}?game=ROULETTE`).flush(full.slice(1));
    await settle();
  });

  it('reports the panel as unavailable (no generic error) when the endpoint answers 404 or 501', async () => {
    store.bind('COURSE_1', 'ROULETTE');
    TestBed.tick();
    http.expectOne(`${BASE}?game=ROULETTE`).flush(null, { status: 404, statusText: 'Not Found' });
    await settle();

    expect(store.unavailable()).toBe(true);
    expect(store.error()).toBe('');
  });
});
