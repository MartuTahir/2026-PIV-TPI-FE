import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../../../core/i18n';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { enumKey, roomHighlights } from './casino-room-display';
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

  it('sums up what a room asks to play it, for the list cards', () => {
    const facts = (room: CasinoRoom): Record<string, string> =>
      Object.fromEntries(roomHighlights(room, i18n).map(fact => [fact.label, fact.value]));

    expect(facts(ROULETTE)).toMatchObject({
      Entrada: 'De 10 a 1.000 monedas',
      'Apuesta por giro': 'De 1 a 10 fichas',
      Horario: 'De 09:00 a 18:30',
    });
    expect(facts(BLACKJACK)).toMatchObject({
      'Apuesta por ronda': 'De 5 a 30 fichas',
      'Pago del blackjack': '6 a 5',
    });
    expect(facts(TRUCO)).toMatchObject({
      Modalidad: '2 contra 2',
      'Apuesta por jugador': '25 monedas',
    });
  });

  it('still lists the schedule of a room that arrives without its parameters', () => {
    const bare = { roomId: 9, name: 'Sin datos', game: 'TRUCO' } as CasinoRoom;

    expect(roomHighlights(bare, i18n).map(fact => fact.label)).toEqual([
      'Horario',
      'Sesiones por día por alumno',
    ]);
  });
});
