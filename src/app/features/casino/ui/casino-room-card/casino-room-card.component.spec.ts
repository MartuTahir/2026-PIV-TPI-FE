import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CasinoRoom } from '../../data-access/casino.models';
import { CasinoRoomCardComponent } from './casino-room-card.component';

const OPEN_ROULETTE: CasinoRoom = {
  roomId: 7,
  name: 'Ruleta fácil',
  game: 'ROULETTE',
  openNow: true,
  opensAt: '18:00:00',
  closesAt: '23:00:00',
  sessionsPerDay: 3,
  config: {
    minBuyIn: 10,
    maxBuyIn: 100,
    maxCashOut: 1000,
    minBet: 1,
    maxBetPerSpin: 10,
    maxBetByType: {},
    payoutByType: { STRAIGHT: 35 },
  },
};

const CLOSED_BLACKJACK: CasinoRoom = {
  roomId: 8,
  name: 'Blackjack nocturno',
  game: 'BLACKJACK',
  openNow: false,
  opensAt: '23:30:00',
  closesAt: '23:55:00',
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
};

const STAFF_TRUCO: CasinoRoom = {
  roomId: 9,
  name: 'Truco de a cuatro',
  game: 'TRUCO',
  status: 'DRAFT',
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

describe('CasinoRoomCardComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    // 20:00 in Argentina.
    vi.setSystemTime(new Date('2026-11-20T23:00:00Z'));
  });

  afterEach(() => vi.useRealTimers());

  function mountFixture(inputs: {
    room: CasinoRoom;
    link?: string;
    playLink?: string | null;
    editLink?: string | null;
    staff?: boolean;
  }): ComponentFixture<CasinoRoomCardComponent> {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideSpanishI18n()],
    });
    const fixture = TestBed.createComponent(CasinoRoomCardComponent);
    fixture.componentRef.setInput('room', inputs.room);
    fixture.componentRef.setInput('link', inputs.link ?? '/game-rooms/c1/rooms/7');
    if (inputs.playLink !== undefined) fixture.componentRef.setInput('playLink', inputs.playLink);
    if (inputs.editLink !== undefined) fixture.componentRef.setInput('editLink', inputs.editLink);
    if (inputs.staff !== undefined) fixture.componentRef.setInput('staff', inputs.staff);
    fixture.detectChanges();
    return fixture;
  }

  function mount(inputs: Parameters<typeof mountFixture>[0]): HTMLElement {
    return mountFixture(inputs).nativeElement as HTMLElement;
  }

  it('enables Play and flips the badge once the room opening time passes on screen', () => {
    const fixture = mountFixture({
      room: { ...CLOSED_BLACKJACK, opensAt: '20:01:00', closesAt: '23:55:00' },
      playLink: '/game-rooms/c1/rooms/8/play',
    });
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Cerrada · abre a las 20:01');
    expect(host.querySelector('a[href="/game-rooms/c1/rooms/8/play"]')).toBeNull();

    vi.advanceTimersByTime(60_000);
    fixture.detectChanges();

    expect(host.textContent).toContain('Abierta');
    expect(host.querySelector('a[href="/game-rooms/c1/rooms/8/play"]')).not.toBeNull();
  });

  it('shows game artwork, 2 key facts, Abierta status, Play primary and Rules secondary for an open student room', () => {
    const host = mount({
      room: OPEN_ROULETTE,
      link: '/game-rooms/c1/rooms/7',
      playLink: '/game-rooms/c1/rooms/7/play',
      staff: false,
    });

    expect(host.querySelector('.emblem')?.getAttribute('data-game')).toBe('ROULETTE');
    expect(host.querySelector('svg')).not.toBeNull();
    expect(host.querySelectorAll('.fact')).toHaveLength(2);
    expect(host.textContent).toContain('Ruleta fácil');
    expect(host.textContent).toContain('Abierta');
    expect(host.textContent).toContain('De 10 a 100 monedas');
    expect(host.textContent).toContain('De 1 a 10 fichas');
    expect(host.textContent).not.toContain('Retiro máximo');

    const play = host.querySelector('a[aria-label="Jugar en Ruleta fácil"]');
    const rules = host.querySelector('a[aria-label="Ver reglas de Ruleta fácil"]');
    expect(play?.getAttribute('href')).toBe('/game-rooms/c1/rooms/7/play');
    expect(play?.textContent).toContain('Jugar');
    expect(rules?.getAttribute('href')).toBe('/game-rooms/c1/rooms/7');
    expect(rules?.textContent).toContain('Reglas');
  });

  it('disables Play with the opening time when a student room is closed', () => {
    const host = mount({
      room: CLOSED_BLACKJACK,
      link: '/game-rooms/c1/rooms/8',
      playLink: '/game-rooms/c1/rooms/8/play',
      staff: false,
    });

    expect(host.querySelector('.emblem')?.getAttribute('data-game')).toBe('BLACKJACK');
    expect(host.textContent).toContain('Cerrada · abre a las 23:30');
    const disabledButton = host.querySelector<HTMLButtonElement>('generic-button button');
    expect(disabledButton?.disabled).toBe(true);
    expect(disabledButton?.textContent).toContain('Abre a las 23:30');
    expect(host.querySelector('a[href="/game-rooms/c1/rooms/8/play"]')).toBeNull();
    expect(host.querySelector('a[href="/game-rooms/c1/rooms/8"]')?.textContent).toContain('Reglas');
  });

  it('keeps status badge and staff actions (Ver detalle and Editar) for staff cards', () => {
    const host = mount({
      room: STAFF_TRUCO,
      link: '/game-rooms/c1/rooms/9',
      editLink: '/game-rooms/c1/rooms/9/edit',
      staff: true,
    });

    expect(host.querySelector('.emblem')?.getAttribute('data-game')).toBe('TRUCO');
    expect(host.textContent).toContain('Borrador');
    expect(host.textContent).toContain('25 monedas');
    expect(host.textContent).toContain('2 contra 2 · A 30 puntos');
    expect(host.textContent).not.toContain('Jugar');

    expect(host.querySelector('a[href="/game-rooms/c1/rooms/9"]')?.textContent).toContain(
      'Ver detalle',
    );
    expect(host.querySelector('a[href="/game-rooms/c1/rooms/9/edit"]')?.textContent).toContain(
      'Editar',
    );
  });
});
