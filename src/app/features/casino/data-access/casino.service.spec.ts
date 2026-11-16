import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { CasinoService, casinoErrorKind, isBankNotConfigured } from './casino.service';

const BASE = '/api/market/courses/COURSE_1/casino';

describe('CasinoService', () => {
  let service: CasinoService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(CasinoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function inContext<T>(build: () => T): T {
    return runInInjectionContext(TestBed.inject(Injector), build);
  }

  async function settle(): Promise<void> {
    await TestBed.inject(ApplicationRef).whenStable();
  }

  it('stays idle without a course', () => {
    inContext(() => {
      service.rooms(
        () => undefined,
        () => true,
        () => 0,
        () => 12,
      );
      service.bank(() => undefined);
      service.summary(() => undefined);
    });
    TestBed.tick();
    http.expectNone(() => true);
  });

  it('reads the staff rooms page from /manage, quietly, as camelCase', async () => {
    const rooms = inContext(() =>
      service.rooms(
        () => 'COURSE_1',
        () => true,
        () => 1,
        () => 12,
      ),
    );
    TestBed.tick();

    const req = http.expectOne(`${BASE}/manage/rooms?page=1&size=12`);
    expect(req.request.method).toBe('GET');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush({
      content: [
        {
          room_id: 7,
          course_id: 'COURSE_1',
          game: 'ROULETTE',
          name: 'Ruleta de los viernes',
          status: 'DRAFT',
          opens_at: '09:00:00',
          closes_at: '18:00:00',
          sessions_per_day: 3,
          turn_timeout_seconds: 30,
          idle_timeout_seconds: 600,
          config: {
            min_buy_in: 10,
            max_buy_in: 100,
            max_cash_out: 300,
            min_bet: 1,
            max_bet_per_spin: 10,
            max_bet_by_type: { STRAIGHT: 5 },
            payout_by_type: { STRAIGHT: 35, RED: 1 },
          },
          version: 2,
        },
      ],
      page: { size: 12, number: 1, total_elements: 13, total_pages: 2 },
    });
    await settle();

    const page = rooms.value();
    expect(page?.page.totalElements).toBe(13);
    const room = page?.content[0];
    expect(room?.roomId).toBe(7);
    expect(room?.status).toBe('DRAFT');
    // The bet types are data, not field names: the case converter must leave them alone.
    expect(room?.game === 'ROULETTE' && room.config.payoutByType).toEqual({ STRAIGHT: 35, RED: 1 });
    expect(room?.game === 'ROULETTE' && room.config.maxBetPerSpin).toBe(10);
  });

  it('reads the published rooms and one room from the student routes', async () => {
    const one = inContext(() => {
      service.rooms(
        () => 'COURSE_1',
        () => false,
        () => 0,
        () => 12,
      );
      return service.room(
        () => 'COURSE_1',
        () => '9',
        () => false,
      );
    });
    TestBed.tick();

    http.expectOne(`${BASE}/rooms?page=0&size=12`).flush({
      content: [],
      page: { size: 12, number: 0, total_elements: 0, total_pages: 0 },
    });
    http.expectOne(`${BASE}/rooms/9`).flush({
      room_id: 9,
      game: 'TRUCO',
      name: 'Truco',
      open_now: true,
      config: {
        mode: 'TWO_VS_TWO',
        points: 30,
        with_flor: false,
        stake: 25,
        commission_percent: 5,
        wait_seconds: 300,
        disconnect_tolerance_seconds: 90,
      },
    });
    await settle();

    const room = one.value();
    expect(room?.openNow).toBe(true);
    expect(room?.game === 'TRUCO' && room.config.commissionPercent).toBe(5);
  });

  it('reads one room, the bank and the summary of the staff', async () => {
    const [bank, summary] = inContext(() => {
      service.room(
        () => 'COURSE_1',
        () => '7',
        () => true,
      );
      return [service.bank(() => 'COURSE_1'), service.summary(() => 'COURSE_1')] as const;
    });
    TestBed.tick();

    http.expectOne(`${BASE}/manage/rooms/7`).flush({ room_id: 7 });
    http.expectOne(`${BASE}/manage/bank`).flush({
      course_id: 'COURSE_1',
      bank_budget: 5000,
      bank_balance: 4870,
      bank_reserved: 35,
      bank_available: 4835,
      refill_period: 'WEEK',
      last_refill_at: '2026-11-16T00:00:00',
      max_net_win_day: 200,
    });
    http.expectOne(`${BASE}/manage/summary`).flush({
      course_id: 'COURSE_1',
      bank_balance: 4870,
      bank_reserved: 35,
      total_buy_ins: 400,
      total_payouts: 425,
      net_issuance: 25,
      session_count: 12,
      round_count: 90,
      top_winners: [],
      top_losers: [],
    });
    await settle();

    expect(bank.value()?.bankAvailable).toBe(4835);
    expect(bank.value()?.refillPeriod).toBe('WEEK');
    expect(summary.value()?.netIssuance).toBe(25);
    expect(summary.value()?.sessionCount).toBe(12);
  });

  it('tells a denied course, a missing room and a bank without setup apart', () => {
    const failed = (status: number): HttpErrorResponse => new HttpErrorResponse({ status });

    expect(casinoErrorKind(failed(403))).toBe('forbidden');
    expect(casinoErrorKind(failed(404))).toBe('notFound');
    expect(casinoErrorKind(failed(0))).toBe('generic');
    expect(casinoErrorKind(failed(500))).toBe('generic');
    expect(isBankNotConfigured(failed(409))).toBe(true);
    expect(isBankNotConfigured(failed(403))).toBe(false);
  });
});
