import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { EVENT_SOURCE_FACTORY } from '../../marketplace/data-access/order-status-stream.service';
import { TrucoTable } from './casino-play.models';
import { CasinoTrucoService } from './casino-truco.service';

const BASE = '/api/market/courses/COURSE_1/casino';

const wireTable = {
  table_id: 8,
  room_id: 11,
  phase: 'PLAYING',
  phase_deadline: '2026-11-20T01:02:00Z',
  version: 5,
  invite_code: 'AB12CD34',
  seats: [
    { seat_no: 1, team: 0, student_id: 'stu-1' },
    { seat_no: 2, team: 1, student_id: 'stu-2' },
  ],
  my_seat: 1,
  match: {
    hand_no: 1,
    score: [0, 0],
    mano_seat: 1,
    current_seat: 1,
    pending_call: null,
    truco_value: 1,
    table_cards: [],
    envido_result: null,
    my_cards: ['1E', '7O', '12B'],
    legal_actions: ['PLAY_CARD', 'ENVIDO', 'TRUCO', 'MAZO'],
    finished: false,
    winner_team: null,
  },
};

describe('CasinoTrucoService', () => {
  let service: CasinoTrucoService;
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
    service = TestBed.inject(CasinoTrucoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('handles sit, leave, table, act, abandon and stream quietly', () => {
    let table: TrucoTable | undefined;

    service.sit('COURSE_1', 42, { inviteCode: 'AB12CD34', team: 0 }).subscribe(v => (table = v));
    const sitReq = http.expectOne(`${BASE}/sessions/42/truco/seat`);
    expect(sitReq.request.method).toBe('POST');
    expect(sitReq.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(sitReq.request.body).toEqual({ invite_code: 'AB12CD34', team: 0 });
    sitReq.flush(wireTable);
    expect(table?.mySeat).toBe(1);
    expect(table?.match?.myCards).toEqual(['1E', '7O', '12B']);

    service.table('COURSE_1', 42).subscribe();
    const getReq = http.expectOne(`${BASE}/sessions/42/truco/table`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(wireTable);

    service.act('COURSE_1', 42, { action: 'PLAY_CARD', card: '1E', version: 5 }).subscribe();
    const actReq = http.expectOne(`${BASE}/sessions/42/truco/actions`);
    expect(actReq.request.method).toBe('POST');
    expect(actReq.request.body).toEqual({ action: 'PLAY_CARD', card: '1E', version: 5 });
    actReq.flush(wireTable);

    service.abandon('COURSE_1', 42).subscribe();
    const abandonReq = http.expectOne(`${BASE}/sessions/42/truco/abandon`);
    expect(abandonReq.request.method).toBe('POST');
    abandonReq.flush(wireTable);

    service.leave('COURSE_1', 42).subscribe();
    const leaveReq = http.expectOne(`${BASE}/sessions/42/truco/seat`);
    expect(leaveReq.request.method).toBe('DELETE');
    leaveReq.flush(wireTable);

    const sub = service.stream('COURSE_1', 42).subscribe();
    expect(streamUrl).toBe(`${BASE}/sessions/42/truco/stream`);
    sub.unsubscribe();
  });
});
