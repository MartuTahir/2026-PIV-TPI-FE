import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  CasinoSavedPlay,
  CasinoSession,
  RouletteSpinResult,
} from '../../data-access/casino-play.models';
import { CasinoRouletteService } from '../../data-access/casino-roulette.service';
import { CasinoSavedPlaysStore } from '../../data-access/casino-saved-plays.store';
import { CasinoRoom } from '../../data-access/casino.models';
import { RouletteGameComponent } from './roulette-game.component';

const ROULETTE_ROOM: CasinoRoom = {
  roomId: 12,
  name: 'Ruleta Europea',
  game: 'ROULETTE',
  openNow: true,
  config: {
    minBuyIn: 10,
    maxBuyIn: 200,
    maxCashOut: 500,
    minBet: 5,
    maxBetPerSpin: 50,
    maxBetByType: {
      STRAIGHT: 20,
    },
    payoutByType: {
      STRAIGHT: 35,
      RED: 1,
      BLACK: 1,
      DOZEN: 2,
      COLUMN: 2,
      EVEN: 1,
      ODD: 1,
    },
  },
};

const ACTIVE_SESSION: CasinoSession = {
  sessionId: 99,
  externalId: 'sess-99',
  courseId: 'course-1',
  roomId: 12,
  status: 'ACTIVE',
  buyIn: 100,
  chips: 100,
  closeReason: null,
  payoutAmount: null,
  lastActivityAt: '2026-11-20T15:00:00Z',
  createdAt: '2026-11-20T15:00:00Z',
  closedAt: null,
};

const SAVED_PLAY_VALID: CasinoSavedPlay = {
  playId: 1,
  game: 'ROULETTE',
  name: 'Pleno 17',
  payload: { bets: [{ type: 'STRAIGHT', selection: 17, amount: 5 }] },
  version: 0,
  createdAt: '2026-11-20T15:00:00Z',
  updatedAt: '2026-11-20T15:00:00Z',
};

const SAVED_PLAY_DISABLED_TYPE: CasinoSavedPlay = {
  playId: 2,
  game: 'ROULETTE',
  name: 'Mayor 19-36',
  payload: { bets: [{ type: 'HIGH', amount: 10 }] },
  version: 0,
  createdAt: '2026-11-20T15:00:00Z',
  updatedAt: '2026-11-20T15:00:00Z',
};

function marketError(status: number, slug: string): HttpErrorResponse {
  return new HttpErrorResponse({
    status,
    error: {
      type: `https://aulaquest.utn.edu.ar/errors/${slug}`,
      title: slug,
      status,
    },
  });
}

describe('RouletteGameComponent', () => {
  let fixture: ComponentFixture<RouletteGameComponent>;
  let spinSpy: ReturnType<typeof vi.fn>;
  let bindSpy: ReturnType<typeof vi.fn>;
  let saveSpy: ReturnType<typeof vi.fn>;
  let playsSignal: ReturnType<typeof signal<readonly CasinoSavedPlay[]>>;

  beforeEach(() => {
    vi.useFakeTimers();
    spinSpy = vi.fn();
    bindSpy = vi.fn();
    saveSpy = vi.fn();
    playsSignal = signal<readonly CasinoSavedPlay[]>([SAVED_PLAY_VALID, SAVED_PLAY_DISABLED_TYPE]);

    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        {
          provide: CasinoRouletteService,
          useValue: { spin: spinSpy },
        },
        {
          provide: CasinoSavedPlaysStore,
          useValue: {
            plays: playsSignal.asReadonly(),
            loading: signal(false).asReadonly(),
            busy: signal(false).asReadonly(),
            error: signal('').asReadonly(),
            unavailable: signal(false).asReadonly(),
            bind: bindSpy,
            save: saveSpy,
            rename: vi.fn(),
            remove: vi.fn(),
          },
        },
      ],
    });
  });

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  function mount(session: CasinoSession = ACTIVE_SESSION): HTMLElement {
    fixture = TestBed.createComponent(RouletteGameComponent);
    fixture.componentRef.setInput('courseId', 'course-1');
    fixture.componentRef.setInput('room', ROULETTE_ROOM);
    fixture.componentRef.setInput('session', session);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function clickSpot(host: HTMLElement, ariaSubstring: string): void {
    const btn = Array.from(host.querySelectorAll<HTMLButtonElement>('button.board-cell')).find(b =>
      b.getAttribute('aria-label')?.includes(ariaSubstring),
    );
    expect(btn, `Expected board button matching "${ariaSubstring}"`).toBeTruthy();
    btn!.click();
    fixture.detectChanges();
  }

  it('restarts the 30 s window with a gentle notice when timer expires without bets', () => {
    const host = mount();
    expect(bindSpy).toHaveBeenCalledWith('course-1', 'ROULETTE');

    // Advance full 30 s countdown without placing any bets.
    vi.advanceTimersByTime(30_000);
    fixture.detectChanges();

    expect(spinSpy).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Pasaron 30 segundos sin apuestas');
    expect(host.textContent).toContain('00:30');
  });

  it('auto-spins at 0 s when bets are placed, announces result, emits chips, and reopens window', async () => {
    const spinResult: RouletteSpinResult = {
      roundId: 42,
      number: 17,
      color: 'BLACK',
      bets: [{ type: 'STRAIGHT', selection: 17, amount: 5, won: true, returned: 180 }],
      chips: 275,
      sessionStatus: 'ACTIVE',
    };
    spinSpy.mockReturnValue(of(spinResult));

    const host = mount();
    const onChips = vi.fn();
    fixture.componentInstance.chipsChange.subscribe(onChips);

    clickSpot(host, 'Pleno 17');
    expect(host.querySelector('button.board-cell[aria-label*="Pleno 17, 5 fichas"]')).toBeTruthy();

    // Expire the 30 s window -> triggers automatic spin and announces "¡No va más!".
    vi.advanceTimersByTime(30_000);
    fixture.detectChanges();

    expect(spinSpy).toHaveBeenCalledWith('course-1', 99, [
      { type: 'STRAIGHT', selection: 17, amount: 5 },
    ]);
    expect(host.textContent).toContain('No va más');

    // Complete wheel animation (~5.4 s fallback timer).
    await vi.advanceTimersByTimeAsync(5_500);
    fixture.detectChanges();

    expect(onChips).toHaveBeenCalledWith(275);
    expect(host.textContent).toContain('Salió 17 negro. Ganaste 175 fichas.');
    expect(host.querySelectorAll('.history-chip')).toHaveLength(1);
    expect(host.querySelector('.history-chip')?.textContent?.trim()).toBe('17');

    // After result hold (~2.4 s), a fresh 30 s betting window opens.
    await vi.advanceTimersByTimeAsync(2_500);
    fixture.detectChanges();
    expect(host.textContent).toContain('Hagan sus apuestas');
  });

  it('applies valid saved plays ready to spin and explains why invalid saved plays are blocked', () => {
    const host = mount();

    const applyButtons = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).filter(
      b => b.textContent?.trim() === 'Aplicar',
    );
    expect(applyButtons).toHaveLength(2);

    // First saved play ("Pleno 17") fits room limits -> places 5 chips on 17.
    applyButtons[0].click();
    fixture.detectChanges();

    expect(host.querySelector('button.board-cell[aria-label*="Pleno 17, 5 fichas"]')).toBeTruthy();
    expect(host.textContent).toContain('Jugada «Pleno 17» aplicada');

    // Second saved play ("Mayor 19-36") uses disabled type HIGH -> explains why and keeps existing board.
    applyButtons[1].click();
    fixture.detectChanges();

    expect(host.textContent).toContain('No se pudo aplicar «Mayor 19-36»');
    expect(host.textContent).toContain('no está habilitado');
    expect(host.querySelector('button.board-cell[aria-label*="Pleno 17, 5 fichas"]')).toBeTruthy();
  });

  it('keeps bets on the board and shows friendly inline error when server rejects the spin', () => {
    spinSpy.mockReturnValue(throwError(() => marketError(409, 'casino-bank-insufficient')));

    const host = mount();
    clickSpot(host, 'Pleno 17');

    const spinBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      b => b.textContent?.trim() === 'Girar',
    )!;
    spinBtn.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('La banca de la sala no alcanza');
    // Bets remain untouched on the board after error.
    expect(host.querySelector('button.board-cell[aria-label*="Pleno 17, 5 fichas"]')).toBeTruthy();
  });

  it('emits sessionChange when spin ends the session (BUSTED / CLOSED)', async () => {
    const bustedResult: RouletteSpinResult = {
      roundId: 55,
      number: 0,
      color: 'GREEN',
      bets: [{ type: 'RED', selection: null, amount: 5, won: false, returned: 0 }],
      chips: 0,
      sessionStatus: 'CLOSED',
    };
    spinSpy.mockReturnValue(of(bustedResult));

    const host = mount({ ...ACTIVE_SESSION, chips: 5 });
    const onSessionChange = vi.fn();
    fixture.componentInstance.sessionChange.subscribe(onSessionChange);

    clickSpot(host, 'Rojo');
    const spinBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      b => b.textContent?.trim() === 'Girar',
    )!;
    spinBtn.click();
    fixture.detectChanges();

    await vi.advanceTimersByTimeAsync(5_500);
    fixture.detectChanges();

    expect(onSessionChange).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 99,
        chips: 0,
        status: 'CLOSED',
        closeReason: 'BUSTED',
      }),
    );
  });

  it('supports right-click removal, doubling, clearing, and repeating the last spun board', async () => {
    const spinResult: RouletteSpinResult = {
      roundId: 77,
      number: 32,
      color: 'RED',
      bets: [{ type: 'RED', selection: null, amount: 10, won: true, returned: 20 }],
      chips: 110,
      sessionStatus: 'ACTIVE',
    };
    spinSpy.mockReturnValue(of(spinResult));

    const host = mount();
    clickSpot(host, 'Rojo');
    expect(host.querySelector('button.board-cell[aria-label*="Rojo, 5 fichas"]')).toBeTruthy();

    // Double 5 -> 10 chips on Rojo.
    const doubleBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      b => b.textContent?.trim() === 'Doblar',
    )!;
    doubleBtn.click();
    fixture.detectChanges();
    expect(host.querySelector('button.board-cell[aria-label*="Rojo, 10 fichas"]')).toBeTruthy();

    // Right-click removes 5 -> back to 5 chips, then add back to 10.
    const redBtn = host.querySelector<HTMLButtonElement>('button.board-cell[aria-label*="Rojo"]')!;
    redBtn.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(host.querySelector('button.board-cell[aria-label*="Rojo, 5 fichas"]')).toBeTruthy();

    clickSpot(host, 'Rojo');
    expect(host.querySelector('button.board-cell[aria-label*="Rojo, 10 fichas"]')).toBeTruthy();

    // Spin and wait for next betting window.
    const spinBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      b => b.textContent?.trim() === 'Girar',
    )!;
    spinBtn.click();
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(8_000);
    fixture.detectChanges();

    // Repeat last restores the 10-chip Rojo bet.
    const repeatBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      b => b.textContent?.trim() === 'Repetir última',
    )!;
    repeatBtn.click();
    fixture.detectChanges();
    expect(host.querySelector('button.board-cell[aria-label*="Rojo, 10 fichas"]')).toBeTruthy();

    // Clear removes all chips from board.
    const clearBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      b => b.textContent?.trim() === 'Limpiar',
    )!;
    clearBtn.click();
    fixture.detectChanges();
    expect(host.querySelector('button.board-cell[aria-label*="Rojo, sin fichas"]')).toBeTruthy();
  });

  it('disposes the 3D wheel when WebGL is lost so an in-flight spin resolves', () => {
    mount();
    const dispose = vi.fn();
    const component = fixture.componentInstance as unknown as {
      wheelScene: { dispose: () => void } | null;
      use2dFallback: () => boolean;
      onStageUnavailable: () => void;
    };
    component.wheelScene = { dispose };

    component.onStageUnavailable();

    expect(dispose).toHaveBeenCalledOnce();
    expect(component.wheelScene).toBeNull();
    expect(component.use2dFallback()).toBe(true);
  });

  it('handles room-closed and session-not-active errors while preserving board bets', () => {
    spinSpy.mockReturnValueOnce(throwError(() => marketError(409, 'casino-room-closed')));
    spinSpy.mockReturnValueOnce(throwError(() => marketError(409, 'casino-session-not-active')));

    const host = mount();
    clickSpot(host, 'Pleno 17');

    const spinBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      b => b.textContent?.trim() === 'Girar',
    )!;
    spinBtn.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('cerrada o pausada');
    expect(host.querySelector('button.board-cell[aria-label*="Pleno 17, 5 fichas"]')).toBeTruthy();

    spinBtn.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('ya no está activa');
    expect(host.querySelector('button.board-cell[aria-label*="Pleno 17, 5 fichas"]')).toBeTruthy();
  });

  it('names chips by value only (R13)', () => {
    const host = mount();
    const labels = Array.from(host.querySelectorAll('.clay-chip-btn')).map(chip =>
      chip.getAttribute('aria-label'),
    );
    expect(labels).toContain('Ficha de 5');
    expect(labels.every(label => !label?.includes('fichas'))).toBe(true);
  });

  it('holds the window while a dialog is open and re-announces a result that landed behind it (R15)', async () => {
    const spinResult: RouletteSpinResult = {
      roundId: 7,
      number: 17,
      color: 'BLACK',
      bets: [{ type: 'STRAIGHT', selection: 17, amount: 5, won: true, returned: 180 }],
      chips: 275,
      sessionStatus: 'ACTIVE',
    };
    spinSpy.mockReturnValue(of(spinResult));
    const host = mount();
    clickSpot(host, 'Pleno 17');

    // A dialog is open: the 30 s window does not run out behind it.
    fixture.componentRef.setInput('interrupted', true);
    fixture.detectChanges();
    vi.advanceTimersByTime(31_000);
    fixture.detectChanges();
    expect(spinSpy).not.toHaveBeenCalled();

    // A spin already requested lands while the dialog is open: the result stays on the table.
    Array.from(host.querySelectorAll('button'))
      .find(b => b.textContent?.includes('Girar'))!
      .click();
    await vi.advanceTimersByTimeAsync(9_000);
    fixture.detectChanges();
    expect(host.querySelector('.outcome-strip')).not.toBeNull();

    // Dialog closed: the result is announced again, then the next round opens.
    fixture.componentRef.setInput('interrupted', false);
    fixture.detectChanges();
    expect(host.querySelector('p.sr-only')?.textContent).toContain('Salió 17 negro');
    await vi.advanceTimersByTimeAsync(2_500);
    fixture.detectChanges();
    expect(host.querySelector('.outcome-strip')).toBeNull();
  });
});
