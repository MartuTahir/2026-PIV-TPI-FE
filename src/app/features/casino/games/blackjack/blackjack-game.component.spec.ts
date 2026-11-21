import { HttpErrorResponse } from '@angular/common/http';
import { ComponentRef, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericLiveAnnouncer } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { CasinoBlackjackService } from '../../data-access/casino-blackjack.service';
import {
  BlackjackSettledRound,
  BlackjackTable,
  CasinoSavedPlay,
  CasinoSession,
} from '../../data-access/casino-play.models';
import { CasinoSavedPlaysStore } from '../../data-access/casino-saved-plays.store';
import { CasinoSessionService } from '../../data-access/casino-session.service';
import { CasinoRoom } from '../../data-access/casino.models';
import { BlackjackGameComponent } from './blackjack-game.component';

const COURSE_ID = 'COURSE_1';
const FUTURE_DEADLINE = new Date(Date.now() + 60_000).toISOString();

const ROOM: CasinoRoom = {
  roomId: 9,
  name: 'Mesa Europea',
  game: 'BLACKJACK',
  openNow: true,
  config: {
    minBuyIn: 10,
    maxBuyIn: 200,
    maxCashOut: 500,
    minBet: 5,
    maxBet: 50,
    seats: 5,
    blackjackPayout: 'THREE_TO_TWO',
    allowDouble: true,
    allowSplit: true,
    allowInsurance: true,
    dealerHitsSoft_17: false,
    decks: 6,
    bettingWindowSeconds: 20,
  },
};

const SESSION: CasinoSession = {
  sessionId: 42,
  externalId: 'ext-42',
  courseId: COURSE_ID,
  roomId: 9,
  status: 'ACTIVE',
  buyIn: 100,
  chips: 100,
  closeReason: null,
  payoutAmount: null,
  lastActivityAt: '2026-11-20T01:00:00Z',
  createdAt: '2026-11-20T01:00:00Z',
  closedAt: null,
};

function makeTable(overrides: Partial<BlackjackTable> = {}): BlackjackTable {
  return {
    tableId: 7,
    roomId: 9,
    phase: 'WAITING',
    phaseDeadline: null,
    version: 1,
    seats: [
      { seatNo: 1, studentId: 'stu-1', leaving: false },
      { seatNo: 2, studentId: 'stu-2', leaving: false },
    ],
    round: null,
    legalActions: [],
    lastRound: null,
    ...overrides,
  };
}

function problemError(slug: string, status = 409): HttpErrorResponse {
  return new HttpErrorResponse({
    status,
    error: {
      type: `https://tpi.utn.frc/errors/${slug}`,
      title: slug,
      status,
      detail: '',
    },
  });
}

describe('BlackjackGameComponent', () => {
  let fixture: ComponentFixture<BlackjackGameComponent>;
  let componentRef: ComponentRef<BlackjackGameComponent>;
  let stream$: Subject<BlackjackTable>;
  let sessionResourceValue: ReturnType<typeof signal<CasinoSession | undefined>>;
  let savedPlaysSignal: ReturnType<typeof signal<readonly CasinoSavedPlay[]>>;

  let blackjackMock: {
    sit: ReturnType<typeof vi.fn>;
    leave: ReturnType<typeof vi.fn>;
    table: ReturnType<typeof vi.fn>;
    bet: ReturnType<typeof vi.fn>;
    act: ReturnType<typeof vi.fn>;
    stream: ReturnType<typeof vi.fn>;
  };
  let sessionServiceMock: {
    session: ReturnType<typeof vi.fn>;
  };
  let savedPlaysStoreMock: {
    plays: ReturnType<typeof signal<readonly CasinoSavedPlay[]>>;
    loading: ReturnType<typeof signal<boolean>>;
    busy: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string>>;
    unavailable: ReturnType<typeof signal<boolean>>;
    bind: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    rename: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  };
  let announcerMock: { announce: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    stream$ = new Subject<BlackjackTable>();
    sessionResourceValue = signal<CasinoSession | undefined>(undefined);
    savedPlaysSignal = signal<readonly CasinoSavedPlay[]>([
      {
        playId: 1,
        game: 'BLACKJACK',
        name: 'Prudente 10',
        payload: { bet: 10 },
        version: 1,
        createdAt: '2026-11-20T00:00:00Z',
        updatedAt: '2026-11-20T00:00:00Z',
      },
      {
        playId: 2,
        game: 'BLACKJACK',
        name: 'Fuera de limite 200',
        payload: { bet: 200 },
        version: 1,
        createdAt: '2026-11-20T00:00:00Z',
        updatedAt: '2026-11-20T00:00:00Z',
      },
    ]);

    blackjackMock = {
      sit: vi.fn(() => of(makeTable({ version: 1 }))),
      leave: vi.fn(() => of(makeTable({ version: 99, seats: [] }))),
      table: vi.fn(() => of(makeTable({ version: 5 }))),
      bet: vi.fn((_c: string, _s: number, amount: number) =>
        of(
          makeTable({
            version: 2,
            phase: 'BETTING',
            phaseDeadline: FUTURE_DEADLINE,
            round: {
              phase: 'BETTING',
              currentSeat: null,
              dealerCards: [],
              seats: [
                {
                  seatNo: 1,
                  studentId: 'stu-1',
                  bet: amount,
                  insurance: 0,
                  abandoned: false,
                  voided: false,
                  hands: [],
                },
              ],
            },
          }),
        ),
      ),
      act: vi.fn(() => of(makeTable({ version: 4, phase: 'PLAYING' }))),
      stream: vi.fn(() => stream$.asObservable()),
    };

    sessionServiceMock = {
      session: vi.fn(() => ({
        value: sessionResourceValue,
        hasValue: (): boolean => sessionResourceValue() !== undefined,
        error: signal(undefined),
        isLoading: signal(false),
        reload: vi.fn(),
      })),
    };

    savedPlaysStoreMock = {
      plays: savedPlaysSignal,
      loading: signal(false),
      busy: signal(false),
      error: signal(''),
      unavailable: signal(false),
      bind: vi.fn(),
      save: vi.fn(),
      rename: vi.fn(),
      remove: vi.fn(),
    };

    announcerMock = { announce: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [BlackjackGameComponent],
      providers: [
        provideFakeI18n({
          'casino.blackjack.total': 'Total {{ total }}',
          'casino.blackjack.actions.hit': 'Pedir',
          'casino.blackjack.actions.stand': 'Plantarse',
          'casino.blackjack.actions.double': 'Doblar',
          'casino.blackjack.actions.split': 'Dividir',
          'casino.blackjack.actions.insurance': 'Seguro',
          'casino.blackjack.seat.you': 'Vos',
          'casino.blackjack.seat.player': 'Jugador {{ number }}',
          'casino.blackjack.turn.yours': 'Es tu turno',
          'casino.blackjack.turn.other': 'Juega Jugador {{ number }}',
          'casino.blackjack.bet.validation.aboveMaxBet': 'Máximo {{ max }}',
          'casino.blackjack.savedPlays.cannotApplyNow': 'No se puede aplicar ahora',
          'casino.blackjack.outcome.win': 'Ganaste',
          'casino.blackjack.settlement.announced':
            'Ronda terminada. Banca {{ dealerTotal }}. {{ outcomes }}. {{ net }}',
        }),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'stu-1' }),
          },
        },
        { provide: CasinoBlackjackService, useValue: blackjackMock },
        { provide: CasinoSessionService, useValue: sessionServiceMock },
        { provide: CasinoSavedPlaysStore, useValue: savedPlaysStoreMock },
        { provide: GenericLiveAnnouncer, useValue: announcerMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BlackjackGameComponent);
    componentRef = fixture.componentRef;
    componentRef.setInput('courseId', COURSE_ID);
    componentRef.setInput('room', ROOM);
    componentRef.setInput('session', SESSION);
    fixture.detectChanges();
  });

  it('sits on init, opens SSE stream, binds saved plays and falls back to 2D without WebGL', () => {
    expect(savedPlaysStoreMock.bind).toHaveBeenCalledWith(COURSE_ID, 'BLACKJACK');
    expect(blackjackMock.sit).toHaveBeenCalledWith(COURSE_ID, 42);
    expect(blackjackMock.stream).toHaveBeenCalledWith(COURSE_ID, 7);

    // Headless jsdom has no WebGL, so CasinoCanvasComponent triggers 2D fallback
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-blackjack-table-2d')).not.toBeNull();
    expect(host.textContent).toContain('Vos');
    expect(host.textContent).toContain('Jugador 2');
  });

  it('shows the action bar only on my turn with legalActions, supports shortcuts and disables until next version', () => {
    const playingMyTurn = makeTable({
      version: 3,
      phase: 'PLAYING',
      phaseDeadline: FUTURE_DEADLINE,
      legalActions: ['DOUBLE', 'HIT', 'STAND'],
      round: {
        phase: 'PLAYING',
        currentSeat: 1,
        dealerCards: ['TC'],
        seats: [
          {
            seatNo: 1,
            studentId: 'stu-1',
            bet: 10,
            insurance: 0,
            abandoned: false,
            voided: false,
            hands: [
              { cards: ['AS', '6D'], bet: 10, fromSplit: false, doubled: false, done: false },
            ],
          },
        ],
      },
    });
    stream$.next(playingMyTurn);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const actionBar = host.querySelector('.action-bar');
    expect(actionBar).not.toBeNull();
    expect(actionBar?.textContent).toContain('Pedir');
    expect(actionBar?.textContent).toContain('Plantarse');
    expect(actionBar?.textContent).toContain('Doblar');
    expect(actionBar?.textContent).not.toContain('Dividir');
    expect(actionBar?.textContent).not.toContain('Seguro');
    expect(host.textContent).toContain('7/17');

    // Keep act() pending to verify bar locks until next table version
    const actPending$ = new Subject<BlackjackTable>();
    blackjackMock.act.mockReturnValueOnce(actPending$.asObservable());

    // Keyboard shortcut 'h' triggers HIT with version 3
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h' }));
    fixture.detectChanges();
    expect(blackjackMock.act).toHaveBeenCalledWith(COURSE_ID, 42, 'HIT', 3);

    // Second shortcut press while waiting for next version is ignored
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's' }));
    expect(blackjackMock.act).toHaveBeenCalledTimes(1);

    // Switching turn to seat 2 hides the action bar and shows "Juega Jugador 2"
    actPending$.next(
      makeTable({
        version: 4,
        phase: 'PLAYING',
        legalActions: ['HIT', 'STAND'],
        round: {
          ...playingMyTurn.round!,
          currentSeat: 2,
        },
      }),
    );
    fixture.detectChanges();
    expect(host.querySelector('.action-bar')).toBeNull();
    expect(host.textContent).toContain('Juega Jugador 2');
  });

  it('ignores keyboard shortcuts when focus is inside an input field', () => {
    stream$.next(
      makeTable({
        version: 3,
        phase: 'PLAYING',
        legalActions: ['HIT', 'STAND'],
        round: {
          phase: 'PLAYING',
          currentSeat: 1,
          dealerCards: ['9S'],
          seats: [
            {
              seatNo: 1,
              studentId: 'stu-1',
              bet: 10,
              insurance: 0,
              abandoned: false,
              voided: false,
              hands: [
                { cards: ['5H', '6D'], bet: 10, fromSplit: false, doubled: false, done: false },
              ],
            },
          ],
        },
      }),
    );
    fixture.detectChanges();

    const input = document.createElement('input');
    document.body.appendChild(input);
    const event = new KeyboardEvent('keydown', { key: 'h', bubbles: true });
    Object.defineProperty(event, 'target', { value: input });
    window.dispatchEvent(event);
    input.remove();

    expect(blackjackMock.act).not.toHaveBeenCalled();
  });

  it('silently refetches the table on 409 casino-version-conflict', () => {
    stream$.next(
      makeTable({
        version: 3,
        phase: 'PLAYING',
        legalActions: ['HIT', 'STAND'],
        round: {
          phase: 'PLAYING',
          currentSeat: 1,
          dealerCards: ['9S'],
          seats: [
            {
              seatNo: 1,
              studentId: 'stu-1',
              bet: 10,
              insurance: 0,
              abandoned: false,
              voided: false,
              hands: [
                { cards: ['5H', '6D'], bet: 10, fromSplit: false, doubled: false, done: false },
              ],
            },
          ],
        },
      }),
    );
    fixture.detectChanges();

    blackjackMock.act.mockReturnValueOnce(
      throwError(() => problemError('casino-version-conflict')),
    );
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h' }));
    fixture.detectChanges();

    expect(blackjackMock.table).toHaveBeenCalledWith(COURSE_ID, 7);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-callout[tone="danger"]'),
    ).toBeNull();
  });

  it('applies a valid saved blackjack bet right away and blocks one outside room limits', () => {
    const validPlay = savedPlaysSignal()[0];
    const invalidPlay = savedPlaysSignal()[1];

    // Applying an out-of-limit saved play shows an inline error and does not call bet()
    (
      fixture.componentInstance as unknown as { onApplySavedPlay(p: CasinoSavedPlay): void }
    ).onApplySavedPlay(invalidPlay);
    fixture.detectChanges();
    expect(blackjackMock.bet).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Máximo 50');

    // Applying a valid saved play immediately calls bet()
    (
      fixture.componentInstance as unknown as { onApplySavedPlay(p: CasinoSavedPlay): void }
    ).onApplySavedPlay(validPlay);
    fixture.detectChanges();
    expect(blackjackMock.bet).toHaveBeenCalledWith(COURSE_ID, 42, 10);
  });

  it('announces settlement, shows GenericCoinDelta and emits chipsChange / sessionChange when busted', () => {
    const chipsEmitted: number[] = [];
    const sessionsEmitted: CasinoSession[] = [];
    fixture.componentInstance.chipsChange.subscribe(v => chipsEmitted.push(v));
    fixture.componentInstance.sessionChange.subscribe(v => sessionsEmitted.push(v));

    const settled: BlackjackSettledRound = {
      roundId: 501,
      settledAt: '2026-11-20T01:20:00Z',
      dealerCards: ['KH', '7S'],
      dealerTotal: 17,
      seats: [
        {
          seatNo: 1,
          studentId: 'stu-1',
          abandoned: false,
          voided: false,
          insurance: 0,
          insuranceReturn: 0,
          totalStake: 10,
          totalReturn: 20,
          net: 10,
          hands: [{ cards: ['QS', '9D'], bet: 10, outcome: 'WIN', return: 20 }],
        },
      ],
    };

    stream$.next(makeTable({ version: 6, phase: 'WAITING', lastRound: settled }));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.settlement-banner')).not.toBeNull();
    expect(host.querySelector('generic-coin-delta')).not.toBeNull();
    expect(announcerMock.announce).toHaveBeenCalled();

    // Session refresh updates chips
    sessionResourceValue.set({ ...SESSION, chips: 110 });
    fixture.detectChanges();
    expect(chipsEmitted).toEqual([110]);

    // Busted session emits sessionChange
    const busted: CasinoSession = {
      ...SESSION,
      chips: 0,
      status: 'CLOSED',
      closeReason: 'BUSTED',
    };
    sessionResourceValue.set(busted);
    fixture.detectChanges();
    expect(sessionsEmitted).toEqual([busted]);
  });

  it('requires confirmation before leaving when a hand is in play', () => {
    stream$.next(
      makeTable({
        version: 3,
        phase: 'PLAYING',
        legalActions: ['HIT', 'STAND'],
        round: {
          phase: 'PLAYING',
          currentSeat: 1,
          dealerCards: ['9S'],
          seats: [
            {
              seatNo: 1,
              studentId: 'stu-1',
              bet: 10,
              insurance: 0,
              abandoned: false,
              voided: false,
              hands: [
                { cards: ['5H', '6D'], bet: 10, fromSplit: false, doubled: false, done: false },
              ],
            },
          ],
        },
      }),
    );
    fixture.detectChanges();

    const instance = fixture.componentInstance as unknown as {
      onRequestLeave(): void;
      confirmLeave(): void;
      leaveConfirmOpen(): boolean;
    };

    instance.onRequestLeave();
    fixture.detectChanges();
    expect(instance.leaveConfirmOpen()).toBe(true);
    expect(blackjackMock.leave).not.toHaveBeenCalled();

    instance.confirmLeave();
    fixture.detectChanges();
    expect(blackjackMock.leave).toHaveBeenCalledWith(COURSE_ID, 42);
  });
});
