import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../../../core/i18n';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import {
  enumKey,
  formatClockTime,
  isRoomOpenNow,
  isWithinSchedule,
  roomHighlights,
  roomOpenStatus,
} from './casino-room-display';
import { CasinoRoom } from './casino.models';

const ROULETTE: CasinoRoom = {
  roomId: 1,
  name: 'Ruleta',
  game: 'ROULETTE',
  opensAt: '09:00:00',
  closesAt: '18:30:00',
  sessionsPerDay: 3,
  idleTimeoutSeconds: 600,
  config: {
    minBuyIn: 10,
    maxBuyIn: 1000,
    maxCashOut: 3000,
    minBet: 1,
    maxBetPerSpin: 10,
    maxBetByType: { STRAIGHT: 5 },
    payoutByType: { STRAIGHT: 35, RED: 1 },
  },
};

const BLACKJACK: CasinoRoom = {
  roomId: 2,
  name: 'Blackjack',
  game: 'BLACKJACK',
  turnTimeoutSeconds: 30,
  idleTimeoutSeconds: 90,
  config: {
    minBuyIn: 20,
    maxBuyIn: 300,
    maxCashOut: 600,
    minBet: 5,
    maxBet: 30,
    seats: 5,
    blackjackPayout: 'SIX_TO_FIVE',
    allowDouble: true,
    allowSplit: false,
    allowInsurance: false,
    dealerHitsSoft_17: true,
    decks: 6,
    bettingWindowSeconds: 15,
  },
};

const TRUCO: CasinoRoom = {
  roomId: 3,
  name: 'Truco',
  game: 'TRUCO',
  turnTimeoutSeconds: 30,
  config: {
    mode: 'TWO_VS_TWO',
    points: 30,
    withFlor: true,
    stake: 25,
    commissionPercent: 5,
    waitSeconds: 300,
    disconnectToleranceSeconds: 90,
  },
};

describe('casino room display', () => {
  let i18n: I18nPort;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    i18n = TestBed.inject(I18nPort);
  });

  it('turns wire enum values into dictionary keys', () => {
    expect(enumKey('THREE_VS_THREE')).toBe('threeVsThree');
    expect(enumKey('ROULETTE')).toBe('roulette');
  });

  it('extracts HH:mm clock times and rejects malformed values', () => {
    expect(formatClockTime('23:30:00')).toBe('23:30');
    expect(formatClockTime('9:05')).toBe('09:05');
    expect(formatClockTime('25:00')).toBeNull();
    expect(formatClockTime(null)).toBeNull();
  });

  it('evaluates same-day and overnight schedules in Argentina time (UTC-3)', () => {
    // 2026-11-20T21:00:00Z is 18:00 in America/Argentina/Buenos_Aires.
    const arg1800 = new Date('2026-11-20T21:00:00Z');
    const arg2330 = new Date('2026-11-21T02:30:00Z');
    const arg0100 = new Date('2026-11-21T04:00:00Z');

    expect(isWithinSchedule('18:00:00', '23:00:00', arg1800)).toBe(true);
    expect(isWithinSchedule('18:00:00', '23:00:00', arg2330)).toBe(false);
    // Overnight window: 22:00 to 02:00 Argentina time.
    expect(isWithinSchedule('22:00:00', '02:00:00', arg2330)).toBe(true);
    expect(isWithinSchedule('22:00:00', '02:00:00', arg0100)).toBe(true);
    expect(isWithinSchedule('22:00:00', '02:00:00', arg1800)).toBe(false);
    // All day when either bound is missing.
    expect(isWithinSchedule(null, null, arg1800)).toBe(true);
  });

  it('computes open/closed status text with opening time when closed', () => {
    const arg2000 = new Date('2026-11-20T23:00:00Z');

    const arg1200 = new Date('2026-11-20T15:00:00Z');
    expect(roomOpenStatus({ ...ROULETTE, openNow: true }, i18n, arg1200)).toEqual({
      open: true,
      label: 'Abierta',
    });
    expect(
      roomOpenStatus(
        { ...ROULETTE, openNow: false, opensAt: '23:30:00', closesAt: '23:55:00' },
        i18n,
        arg2000,
      ),
    ).toEqual({
      open: false,
      label: 'Cerrada · abre a las 23:30',
    });
    expect(roomOpenStatus({ ...BLACKJACK, openNow: false }, i18n, arg2000)).toEqual({
      open: false,
      label: 'Cerrada ahora',
    });
    // Staff room without openNow: only PUBLISHED and within schedule counts as open.
    expect(isRoomOpenNow({ ...ROULETTE, status: 'DRAFT' }, arg2000)).toBe(false);
    expect(isRoomOpenNow({ ...ROULETTE, status: 'PAUSED' }, arg2000)).toBe(false);
    expect(isRoomOpenNow({ ...ROULETTE, status: 'PUBLISHED' }, arg2000)).toBe(false);
    expect(isRoomOpenNow({ ...BLACKJACK, status: 'PUBLISHED' }, arg2000)).toBe(true);
  });

  it('follows the schedule over a stale openNow read before the room opened or closed', () => {
    const arg2000 = new Date('2026-11-20T23:00:00Z');
    const opensAt2000 = { ...ROULETTE, opensAt: '20:00:00', closesAt: '23:00:00' };

    expect(isRoomOpenNow({ ...opensAt2000, openNow: false }, arg2000)).toBe(true);
    expect(isRoomOpenNow({ ...ROULETTE, openNow: true }, arg2000)).toBe(false);
    // Without a schedule the backend flag still decides.
    expect(isRoomOpenNow({ ...BLACKJACK, openNow: false }, arg2000)).toBe(false);
  });

  it('returns the two key facts per game for the visual room cards', () => {
    expect(roomHighlights(ROULETTE, i18n)).toEqual([
      { label: 'Entrada', value: 'De 10 a 1.000 monedas' },
      { label: 'Apuesta por giro', value: 'De 1 a 10 fichas' },
    ]);
    expect(roomHighlights(BLACKJACK, i18n)).toEqual([
      { label: 'Entrada', value: 'De 20 a 300 monedas' },
      { label: 'Apuesta por ronda', value: 'De 5 a 30 fichas' },
    ]);
    expect(roomHighlights(TRUCO, i18n)).toEqual([
      { label: 'Apuesta por jugador', value: '25 monedas' },
      { label: 'Modalidad', value: '2 contra 2 · A 30 puntos' },
    ]);
  });

  it('falls back to the schedule when a room arrives without its parameters', () => {
    const bare = { roomId: 9, name: 'Sin datos', game: 'TRUCO' } as CasinoRoom;

    expect(roomHighlights(bare, i18n)).toEqual([{ label: 'Horario', value: 'Todo el día' }]);
  });

  it('formats closed-room schedule notice without duplicated preposition', () => {
    const schedule = i18n.t('casino.value.schedule', { from: '23:30', to: '23:55' });
    const notice = i18n.t('casino.play.lobby.closedSchedule', { schedule });

    expect(notice).not.toMatch(/de\s+de/i);
    expect(notice).toContain('De 23:30 a 23:55');
  });
});
