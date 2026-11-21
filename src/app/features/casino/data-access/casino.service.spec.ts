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

  it('sends the search and the filters only to the staff route', () => {
    const staff = { value: true };
    inContext(() =>
      service.rooms(
        () => 'COURSE_1',
        () => staff.value,
        () => 0,
        () => 12,
        () => ({ search: 'ruleta lenta', game: 'ROULETTE', status: 'PAUSED' }),
      ),
    );
    TestBed.tick();
    http
      .expectOne(
        `${BASE}/manage/rooms?page=0&size=12&search=ruleta+lenta&game=ROULETTE&status=PAUSED`,
      )
      .flush({ content: [], page: { size: 12, number: 0, total_elements: 0, total_pages: 0 } });

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(CasinoService);
    http = TestBed.inject(HttpTestingController);
    inContext(() =>
      service.rooms(
        () => 'COURSE_1',
        () => false,
        () => 0,
        () => 12,
        () => ({ search: 'ruleta', game: 'ROULETTE' }),
      ),
    );
    TestBed.tick();
    http
      .expectOne(`${BASE}/rooms?page=0&size=12`)
      .flush({ content: [], page: { size: 12, number: 0, total_elements: 0, total_pages: 0 } });
  });

  it('reads the summary of some days and the balance at the close of each hour, quietly', async () => {
    const range = { from: '2026-11-20', to: '2026-11-20' };
    const history = inContext(() => {
      service.summary(
        () => 'COURSE_1',
        () => range,
      );
      return service.balanceHistory(
        () => 'COURSE_1',
        () => range,
        () => 'HOUR',
      );
    });
    TestBed.tick();
    http.expectOne(`${BASE}/manage/summary?from=2026-11-20&to=2026-11-20`).flush({
      total_buy_ins: 1,
      total_payouts: 2,
      net_issuance: 1,
      session_count: 1,
      round_count: 1,
      top_winners: [{ student_id: 's1', net_chips: 20 }],
      top_losers: [],
    });
    const req = http.expectOne(
      `${BASE}/manage/bank/balance-history?from=2026-11-20&to=2026-11-20&granularity=HOUR`,
    );
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush([
      { period_start: '2026-11-20T03:00:00Z', at: '2026-11-20T04:00:00Z', balance: 4800 },
    ]);
    await settle();
    expect(history.value()).toEqual([
      { periodStart: '2026-11-20T03:00:00Z', at: '2026-11-20T04:00:00Z', balance: 4800 },
    ]);
  });

  it('reads the whole course without days', () => {
    inContext(() => {
      service.summary(() => 'COURSE_1');
      service.balanceHistory(
        () => 'COURSE_1',
        () => ({}),
        () => 'DAY',
      );
    });
    TestBed.tick();
    http.expectOne(`${BASE}/manage/summary`).flush({});
    http.expectOne(`${BASE}/manage/bank/balance-history?granularity=DAY`).flush([]);
  });

  it('reads who is playing in the course from /manage/live, quietly, as camelCase', async () => {
    const live = inContext(() => service.live(() => 'COURSE_1'));
    TestBed.tick();
    const req = http.expectOne(`${BASE}/manage/live`);
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush({ players_now: 9, rooms_with_players: 4, open_tables: 3 });
    await settle();
    expect(live.value()).toEqual({ playersNow: 9, roomsWithPlayers: 4, openTables: 3 });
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

  it('tells a course with the casino off apart from a denied course', () => {
    const problem = (slug: string): HttpErrorResponse =>
      new HttpErrorResponse({
        status: 403,
        error: { type: `https://tpi/problems/${slug}`, status: 403 },
      });

    expect(casinoErrorKind(problem('casino-disabled-for-course'))).toBe('disabled');
    expect(casinoErrorKind(problem('course-access-denied'))).toBe('forbidden');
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

  it('reads the templates of a game from the staff route', async () => {
    const templates = inContext(() =>
      service.templates(
        () => 'COURSE_1',
        () => 'TRUCO',
      ),
    );
    TestBed.tick();

    http.expectOne(`${BASE}/manage/templates?game=TRUCO`).flush([
      {
        template: 'EASY',
        game: 'TRUCO',
        name: 'Truco fácil',
        sessions_per_day: 3,
        turn_timeout_seconds: 30,
        idle_timeout_seconds: 600,
        config: { mode: 'ONE_VS_ONE', points: 15, with_flor: false, stake: 10 },
      },
    ]);
    await settle();

    expect(templates.value()?.[0]).toMatchObject({
      template: 'EASY',
      sessionsPerDay: 3,
      config: { mode: 'ONE_VS_ONE', withFlor: false },
    });
  });

  it('creates a roulette room in snake_case, keeping the bet type keys, quietly', () => {
    service
      .createRoom('COURSE_1', {
        game: 'ROULETTE',
        template: 'EASY',
        name: 'Ruleta del viernes',
        opensAt: '18:00',
        closesAt: '23:00',
        sessionsPerDay: 3,
        turnTimeoutSeconds: 60,
        idleTimeoutSeconds: 600,
        config: {
          minBuyIn: 10,
          maxBuyIn: 100,
          maxCashOut: 300,
          minBet: 1,
          maxBetPerSpin: 10,
          maxBetByType: { STRAIGHT: 5 },
          payoutByType: { STRAIGHT: 35, RED: 1 },
        },
      })
      .subscribe();

    const request = http.expectOne(`${BASE}/manage/rooms`);
    expect(request.request.method).toBe('POST');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.body).toEqual({
      game: 'ROULETTE',
      template: 'EASY',
      name: 'Ruleta del viernes',
      opens_at: '18:00',
      closes_at: '23:00',
      sessions_per_day: 3,
      turn_timeout_seconds: 60,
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
    });
    request.flush({ room_id: 7, game: 'ROULETTE', name: 'Ruleta del viernes', status: 'DRAFT' });
  });

  it('edits a blackjack room with its version and the exact dealer_hits_soft_17 key', () => {
    service
      .updateRoom('COURSE_1', 9, {
        name: 'Blackjack',
        opensAt: null,
        closesAt: null,
        sessionsPerDay: 2,
        turnTimeoutSeconds: 30,
        idleTimeoutSeconds: 600,
        version: 4,
        config: {
          minBuyIn: 20,
          maxBuyIn: 300,
          maxCashOut: 600,
          minBet: 5,
          maxBet: 30,
          seats: 5,
          blackjackPayout: 'THREE_TO_TWO',
          allowDouble: true,
          allowSplit: true,
          allowInsurance: false,
          dealerHitsSoft_17: true,
          decks: 6,
          bettingWindowSeconds: 15,
        },
      })
      .subscribe();

    const request = http.expectOne(`${BASE}/manage/rooms/9`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({
      opens_at: null,
      closes_at: null,
      version: 4,
      config: { dealer_hits_soft_17: true, blackjack_payout: 'THREE_TO_TWO', max_bet: 30 },
    });
    request.flush({});
  });

  it('publishes, pauses and deletes a room', () => {
    service.publishRoom('COURSE_1', 9).subscribe();
    service.pauseRoom('COURSE_1', 9).subscribe();
    service.deleteRoom('COURSE_1', 9).subscribe();

    expect(http.expectOne(`${BASE}/manage/rooms/9/publish`).request.method).toBe('POST');
    expect(http.expectOne(`${BASE}/manage/rooms/9/pause`).request.method).toBe('POST');
    const removal = http.expectOne(`${BASE}/manage/rooms/9`);
    expect(removal.request.method).toBe('DELETE');
    expect(removal.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sets the bank up without the caps left empty and tops it up', () => {
    service.configureBank('COURSE_1', { bankBudget: 5000, refillPeriod: 'WEEK' }).subscribe();
    service.topUpBank('COURSE_1', 500).subscribe();

    const config = http.expectOne(`${BASE}/manage/bank`);
    expect(config.request.method).toBe('PUT');
    expect(JSON.parse(JSON.stringify(config.request.body))).toEqual({
      bank_budget: 5000,
      refill_period: 'WEEK',
    });
    const topUp = http.expectOne(`${BASE}/manage/bank/top-ups`);
    expect(topUp.request.method).toBe('POST');
    expect(topUp.request.body).toEqual({ amount: 500 });
  });
});
