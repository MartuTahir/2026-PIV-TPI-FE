import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { EVENT_SOURCE_FACTORY } from '../../marketplace/data-access/order-status-stream.service';
import { CasinoBlackjackService } from './casino-blackjack.service';
import { BlackjackTable } from './casino-play.models';

const BASE = '/api/market/courses/COURSE_1/casino';

const wireTable = {
  table_id: 3,
  room_id: 9,
  phase: 'PLAYING',
  phase_deadline: '2026-11-20T01:02:00Z',
  version: 4,
  seats: [{ seat_no: 1, student_id: 'stu-1', leaving: false }],
  round: {
    phase: 'PLAYING',
    current_seat: 1,
    dealer_cards: ['AS'],
    seats: [
      {
        seat_no: 1,
        student_id: 'stu-1',
        bet: 10,
        insurance: 0,
        abandoned: false,
        voided: false,
        hands: [{ cards: ['9H', '2D'], bet: 10, from_split: false, doubled: false, done: false }],
      },
    ],
  },
  legal_actions: ['HIT', 'STAND', 'DOUBLE'],
  last_round: null,
};

describe('CasinoBlackjackService', () => {
  let service: CasinoBlackjackService;
  let http: HttpTestingController;
  let streamUrl = '';

  beforeEach(() => {
    streamUrl = '';
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        {
          provide: EVENT_SOURCE_FACTORY,
          useValue: (url: string): EventSource => {
            streamUrl = url;
            return {
              readyState: 1,
              onerror: null,
              addEventListener: (): void => undefined,
              close: (): void => undefined,
            } as unknown as EventSource;
          },
        },
      ],
    });
    service = TestBed.inject(CasinoBlackjackService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('handles sit, leave, table, bet, act and stream endpoints quietly', () => {
    let table: BlackjackTable | undefined;

    service.sit('COURSE_1', 42).subscribe(value => (table = value));
    const sitReq = http.expectOne(`${BASE}/sessions/42/blackjack/seat`);
    expect(sitReq.request.method).toBe('POST');
    expect(sitReq.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    sitReq.flush(wireTable);
    expect(table?.tableId).toBe(3);
    expect(table?.legalActions).toEqual(['HIT', 'STAND', 'DOUBLE']);

    service.table('COURSE_1', 3).subscribe();
    const getReq = http.expectOne(`${BASE}/tables/3`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(wireTable);

    service.bet('COURSE_1', 42, 15).subscribe();
    const betReq = http.expectOne(`${BASE}/sessions/42/blackjack/bets`);
    expect(betReq.request.method).toBe('POST');
    expect(betReq.request.body).toEqual({ amount: 15 });
    betReq.flush(wireTable);

    service.act('COURSE_1', 42, 'HIT', 4).subscribe();
    const actReq = http.expectOne(`${BASE}/sessions/42/blackjack/actions`);
    expect(actReq.request.method).toBe('POST');
    expect(actReq.request.body).toEqual({ action: 'HIT', version: 4 });
    actReq.flush(wireTable);

    service.leave('COURSE_1', 42).subscribe();
    const leaveReq = http.expectOne(`${BASE}/sessions/42/blackjack/seat`);
    expect(leaveReq.request.method).toBe('DELETE');
    leaveReq.flush(wireTable);

    const sub = service.stream('COURSE_1', 3).subscribe();
    expect(streamUrl).toBe(`${BASE}/tables/3/stream`);
    sub.unsubscribe();
  });
});
