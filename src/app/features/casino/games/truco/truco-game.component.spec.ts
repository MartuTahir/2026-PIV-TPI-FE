import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { EVENT_SOURCE_FACTORY } from '../../../marketplace/data-access/order-status-stream.service';
import { CasinoSession } from '../../data-access/casino-play.models';
import { CasinoRoom } from '../../data-access/casino.models';
import { TrucoGameComponent } from './truco-game.component';

const BASE = '/api/market/courses/COURSE_1/casino';

const TRUCO_ROOM: CasinoRoom = {
  roomId: 11,
  game: 'TRUCO',
  name: 'Truco 2vs2',
  openNow: true,
  config: {
    mode: 'TWO_VS_TWO',
    points: 30,
    withFlor: false,
    stake: 25,
    commissionPercent: 5,
    waitSeconds: 300,
    disconnectToleranceSeconds: 90,
  },
};

const ACTIVE_SESSION: CasinoSession = {
  sessionId: 42,
  externalId: 'ext-42',
  courseId: 'COURSE_1',
  roomId: 11,
  status: 'ACTIVE',
  buyIn: 25,
  chips: 25,
  closeReason: null,
  payoutAmount: null,
  lastActivityAt: '2026-11-20T01:00:00Z',
  createdAt: '2026-11-20T01:00:00Z',
  closedAt: null,
};

const FUTURE_DEADLINE = new Date(Date.now() + 300_000).toISOString();

const WAITING_WIRE = {
  table_id: 8,
  room_id: 11,
  phase: 'WAITING',
  phase_deadline: FUTURE_DEADLINE,
  version: 1,
  invite_code: 'AB12CD34',
  seats: [{ seat_no: 1, team: 0, student_id: 'stu-1' }],
  my_seat: 1,
  match: null,
};

const PLAYING_WIRE = {
  table_id: 8,
  room_id: 11,
  phase: 'PLAYING',
  phase_deadline: FUTURE_DEADLINE,
  version: 5,
  invite_code: 'AB12CD34',
  seats: [
    { seat_no: 1, team: 0, student_id: 'stu-1' },
    { seat_no: 2, team: 1, student_id: 'stu-2' },
    { seat_no: 3, team: 0, student_id: 'stu-3' },
    { seat_no: 4, team: 1, student_id: 'stu-4' },
  ],
  my_seat: 1,
  match: {
    hand_no: 1,
    score: [12, 9],
    mano_seat: 1,
    current_seat: 1,
    pending_call: null,
    truco_value: 2,
    table_cards: [],
    envido_result: { points: 31, seat_no: 2 },
    my_cards: ['1E', '7O', '12B'],
    legal_actions: ['PLAY_CARD', 'ENVIDO', 'TRUCO', 'MAZO'],
    finished: false,
    winner_team: null,
  },
};

const FINISHED_WIRE = {
  ...PLAYING_WIRE,
  version: 9,
  seats: [],
  match: {
    ...PLAYING_WIRE.match,
    score: [30, 14],
    current_seat: null,
    legal_actions: [],
    finished: true,
    winner_team: 0,
  },
};

describe('TrucoGameComponent', () => {
  let fixture: ComponentFixture<TrucoGameComponent>;
  let http: HttpTestingController;
  let emittedChips: number[];
  let emittedSessions: CasinoSession[];

  function mount(queryCode?: string): HTMLElement {
    emittedChips = [];
    emittedSessions = [];

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideSpanishI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(queryCode ? { code: queryCode } : {}),
            },
          },
        },
        {
          provide: EVENT_SOURCE_FACTORY,
          useValue: (): EventSource =>
            ({
              readyState: 1,
              onerror: null,
              addEventListener: (): void => undefined,
              close: (): void => undefined,
            }) as unknown as EventSource,
        },
      ],
    });

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TrucoGameComponent);
    fixture.componentRef.setInput('courseId', 'COURSE_1');
    fixture.componentRef.setInput('room', TRUCO_ROOM);
    fixture.componentRef.setInput('session', ACTIVE_SESSION);
    fixture.componentInstance.chipsChange.subscribe(v => emittedChips.push(v));
    fixture.componentInstance.sessionChange.subscribe(v => emittedSessions.push(v));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function clickButton(label: string, scope = 'body'): void {
    const btn = Array.from(document.querySelectorAll(`${scope} button`)).find(b =>
      b.textContent?.trim().includes(label),
    ) as HTMLButtonElement | undefined;
    btn?.click();
  }

  afterEach(() => http.verify());

  it('prefills ?code= from URL, joins a waiting table, and lets the student leave', () => {
    const host = mount('ab12cd34');

    // Initial mount checks if already seated -> 404 => join screen
    http
      .expectOne(`${BASE}/sessions/42/truco/table`)
      .flush(
        { type: 'https://tpi/problems/casino-table-not-found', status: 404 },
        { status: 404, statusText: 'Not Found' },
      );
    fixture.detectChanges();

    expect(host.textContent).toContain('Buscar mesa');
    const codeInput = host.querySelector('input')!;
    expect(codeInput.value).toBe('AB12CD34');

    clickButton('Unirme con código');
    const sitReq = http.expectOne(`${BASE}/sessions/42/truco/seat`);
    expect(sitReq.request.body).toEqual({ invite_code: 'AB12CD34' });
    sitReq.flush(WAITING_WIRE);
    fixture.detectChanges();

    expect(host.textContent).toContain('AB12CD34');
    expect(host.textContent).toContain('Salir de la mesa');

    clickButton('Salir de la mesa');
    const leaveReq = http.expectOne(`${BASE}/sessions/42/truco/seat`);
    expect(leaveReq.request.method).toBe('DELETE');
    leaveReq.flush({ ...WAITING_WIRE, seats: [] });
    fixture.detectChanges();

    expect(host.textContent).toContain('Buscar mesa');
  });

  it('plays a card, refetches silently on 409 version conflict, and confirms Mazo before sending', () => {
    const host = mount();

    http.expectOne(`${BASE}/sessions/42/truco/table`).flush(PLAYING_WIRE);
    fixture.detectChanges();

    expect(host.textContent).toContain('La mano vale 2');
    expect(host.textContent).toContain('Envido: ganó Jugador 2 con 31');
    expect(host.textContent).toContain('Nosotros');
    expect(host.textContent).toContain('Ellos');

    // Play card 1 via keyboard shortcut '1'
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    const playReq = http.expectOne(`${BASE}/sessions/42/truco/actions`);
    expect(playReq.request.body).toEqual({ action: 'PLAY_CARD', card: '1E', version: 5 });

    // Simulate 409 casino-version-conflict -> silent refetch without error banner
    playReq.flush(
      { type: 'https://tpi/problems/casino-version-conflict', status: 409 },
      { status: 409, statusText: 'Conflict' },
    );
    const refetchReq = http.expectOne(`${BASE}/sessions/42/truco/table`);
    refetchReq.flush({ ...PLAYING_WIRE, version: 6 });
    fixture.detectChanges();

    expect(host.querySelector('generic-callout[tone="danger"]')).toBeNull();

    // Clicking Mazo opens confirmation modal first (no HTTP yet)
    clickButton('Irse al mazo');
    fixture.detectChanges();
    http.expectNone(`${BASE}/sessions/42/truco/actions`);

    clickButton('Sí, irme al mazo', 'generic-confirm-modal');
    const mazoReq = http.expectOne(`${BASE}/sessions/42/truco/actions`);
    expect(mazoReq.request.body).toEqual({ action: 'MAZO', version: 6 });
    mazoReq.flush({ ...PLAYING_WIRE, version: 7 });
    fixture.detectChanges();
  });

  it('shows winner screen with pot display, refreshes session chips, and emits sessionChange on CTA', () => {
    const host = mount();

    http.expectOne(`${BASE}/sessions/42/truco/table`).flush(FINISHED_WIRE);
    fixture.detectChanges();

    // Session refresh runs automatically once match finishes
    const sessReq = http.expectOne(`${BASE}/sessions/42`);
    sessReq.flush({
      session_id: 42,
      external_id: 'ext-42',
      course_id: 'COURSE_1',
      room_id: 11,
      status: 'PAYOUT_PENDING',
      buy_in: 25,
      chips: 48,
      close_reason: 'CASH_OUT',
      payout_amount: 48,
      last_activity_at: '2026-11-20T01:15:00Z',
      created_at: '2026-11-20T01:00:00Z',
      closed_at: '2026-11-20T01:15:00Z',
    });
    fixture.detectChanges();

    expect(host.textContent).toContain('¡Ganaron!');
    expect(host.textContent).toContain('47 monedas');
    expect(emittedChips).toEqual([48]);
    expect(emittedSessions).toEqual([]);

    clickButton('Ver resumen de la sesión');
    expect(emittedSessions).toHaveLength(1);
    expect(emittedSessions[0].status).toBe('PAYOUT_PENDING');
  });

  it('does not re-check the seat when session is re-emitted with the same ids', () => {
    mount();
    http.expectOne(`${BASE}/sessions/42/truco/table`).flush(PLAYING_WIRE);
    fixture.detectChanges();

    fixture.componentRef.setInput('session', { ...ACTIVE_SESSION, chips: 48 });
    fixture.detectChanges();

    http.expectNone(`${BASE}/sessions/42/truco/table`);
  });

  it('requires destructive confirmation before abandoning an active match', () => {
    mount();
    http.expectOne(`${BASE}/sessions/42/truco/table`).flush(PLAYING_WIRE);
    fixture.detectChanges();

    clickButton('Abandonar partida');
    fixture.detectChanges();
    http.expectNone(`${BASE}/sessions/42/truco/abandon`);

    clickButton('Sí, abandonar partida', 'generic-confirm-modal');
    const abandonReq = http.expectOne(`${BASE}/sessions/42/truco/abandon`);
    expect(abandonReq.request.method).toBe('POST');
    abandonReq.flush({
      ...FINISHED_WIRE,
      match: { ...FINISHED_WIRE.match, winner_team: 1 },
    });
    fixture.detectChanges();

    http.expectOne(`${BASE}/sessions/42`).flush({
      session_id: 42,
      external_id: 'ext-42',
      course_id: 'COURSE_1',
      room_id: 11,
      status: 'CLOSED',
      buy_in: 25,
      chips: 0,
      close_reason: 'BUSTED',
      payout_amount: 0,
      last_activity_at: '2026-11-20T01:15:00Z',
      created_at: '2026-11-20T01:00:00Z',
      closed_at: '2026-11-20T01:15:00Z',
    });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Perdieron');
    expect(emittedChips).toEqual([0]);
  });
});
