import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { RouletteSpinResult } from './casino-play.models';
import { CasinoRouletteService } from './casino-roulette.service';

const BASE = '/api/market/courses/COURSE_1/casino';

describe('CasinoRouletteService', () => {
  let service: CasinoRouletteService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(CasinoRouletteService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts spin bets quietly and maps the response to camelCase', () => {
    let result: RouletteSpinResult | undefined;

    service
      .spin('COURSE_1', 42, [
        { type: 'STRAIGHT', selection: 17, amount: 5 },
        { type: 'RED', selection: null, amount: 10 },
      ])
      .subscribe(value => (result = value));

    const req = http.expectOne(`${BASE}/sessions/42/roulette/spins`);
    expect(req.request.method).toBe('POST');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(req.request.body).toEqual({
      bets: [
        { type: 'STRAIGHT', selection: 17, amount: 5 },
        { type: 'RED', amount: 10 },
      ],
    });

    req.flush({
      round_id: 99,
      number: 17,
      color: 'BLACK',
      bets: [
        { type: 'STRAIGHT', selection: 17, amount: 5, won: true, returned: 180 },
        { type: 'RED', selection: null, amount: 10, won: false, returned: 0 },
      ],
      chips: 215,
      session_status: 'ACTIVE',
    });

    expect(result?.roundId).toBe(99);
    expect(result?.number).toBe(17);
    expect(result?.chips).toBe(215);
    expect(result?.sessionStatus).toBe('ACTIVE');
    expect(result?.bets[0].won).toBe(true);
  });
});
