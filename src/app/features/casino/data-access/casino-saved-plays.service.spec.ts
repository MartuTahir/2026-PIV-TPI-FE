import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { CasinoSavedPlay } from './casino-play.models';
import { CasinoSavedPlaysService } from './casino-saved-plays.service';

const BASE = '/api/market/courses/COURSE_1/casino/me/saved-plays';

const wirePlay = {
  play_id: 12,
  game: 'ROULETTE',
  name: 'Docenas seguras',
  payload: { bets: [{ type: 'DOZEN', selection: 1, amount: 10 }] },
  version: 0,
  created_at: '2026-11-20T15:00:00Z',
  updated_at: '2026-11-20T15:00:00Z',
};

describe('CasinoSavedPlaysService', () => {
  let service: CasinoSavedPlaysService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(CasinoSavedPlaysService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads plays filtered by game quietly and converts keys to camelCase', async () => {
    const resource = runInInjectionContext(TestBed.inject(Injector), () =>
      service.plays(
        () => 'COURSE_1',
        () => 'ROULETTE',
      ),
    );
    TestBed.tick();

    const req = http.expectOne(`${BASE}?game=ROULETTE`);
    expect(req.request.method).toBe('GET');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush([wirePlay]);

    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.[0].playId).toBe(12);
    expect(resource.value()?.[0].name).toBe('Docenas seguras');
  });

  it('creates, updates and removes saved plays quietly', () => {
    let created: CasinoSavedPlay | undefined;
    service
      .create('COURSE_1', {
        game: 'BLACKJACK',
        name: 'Prudente',
        payload: { bet: 5 },
      })
      .subscribe(play => (created = play));

    const postReq = http.expectOne(BASE);
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(postReq.request.body).toEqual({
      game: 'BLACKJACK',
      name: 'Prudente',
      payload: { bet: 5 },
    });
    postReq.flush({
      ...wirePlay,
      play_id: 15,
      game: 'BLACKJACK',
      name: 'Prudente',
      payload: { bet: 5 },
    });
    expect(created?.playId).toBe(15);

    service
      .update('COURSE_1', 15, { name: 'Prudente 10', payload: { bet: 10 }, version: 0 })
      .subscribe();
    const putReq = http.expectOne(`${BASE}/15`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual({ name: 'Prudente 10', payload: { bet: 10 }, version: 0 });
    putReq.flush({ ...wirePlay, play_id: 15, version: 1 });

    service.remove('COURSE_1', 15).subscribe();
    const delReq = http.expectOne(`${BASE}/15`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null, { status: 204, statusText: 'No Content' });
  });
});
