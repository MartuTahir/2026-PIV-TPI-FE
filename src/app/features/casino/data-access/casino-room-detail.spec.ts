import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../../../core/i18n';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import {
  RoomDetailFact,
  RoomStat,
  bankCoverage,
  isOverBudget,
  roomFacts,
  roomRuleGroups,
  roomStats,
  rouletteBetRows,
} from './casino-room-detail';
import { roomFormFrom } from './casino-room-form';
import { roomReading } from './casino-room-reading';
import { CasinoBank, CasinoRoom } from './casino.models';

const ROULETTE: CasinoRoom = {
  roomId: 1,
  name: 'Ruleta',
  game: 'ROULETTE',
  opensAt: '18:00:00',
  closesAt: '23:00:00',
  sessionsPerDay: 3,
  turnTimeoutSeconds: 60,
  idleTimeoutSeconds: 600,
  config: {
    minBuyIn: 20,
    maxBuyIn: 300,
    maxCashOut: 900,
    minBet: 5,
    maxBetPerSpin: 30,
    maxBetByType: { STRAIGHT: 5 },
    payoutByType: { STRAIGHT: 35, RED: 1, DOZEN: 2 },
  },
};

const BLACKJACK: CasinoRoom = {
  roomId: 2,
  name: 'Blackjack',
  game: 'BLACKJACK',
  sessionsPerDay: 2,
  turnTimeoutSeconds: 30,
  idleTimeoutSeconds: 90,
  config: {
    minBuyIn: 20,
    maxBuyIn: 300,
    maxCashOut: 900,
    minBet: 5,
    maxBet: 30,
    seats: 5,
    blackjackPayout: 'SIX_TO_FIVE',
    allowDouble: true,
    allowSplit: true,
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
  sessionsPerDay: 3,
  turnTimeoutSeconds: 30,
  idleTimeoutSeconds: 600,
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

const bank = (budget: number): CasinoBank => ({
  bankBudget: budget,
  bankBalance: budget,
  bankReserved: 0,
  bankAvailable: budget,
  refillPeriod: 'WEEK',
});

describe('casino room detail', () => {
  let i18n: I18nPort;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    i18n = TestBed.inject(I18nPort);
  });

  const values = (items: readonly (RoomStat | RoomDetailFact)[]): Record<string, string> =>
    Object.fromEntries(items.map(item => [item.label, item.value]));

  describe('bank coverage', () => {
    it('checks the largest round against the budget, as tpi-market does before publishing', () => {
      // Roulette: the bet per spin times the best payout it offers.
      expect(bankCoverage(ROULETTE, bank(4200))).toEqual({ need: 30 * 35, budget: 4200 });
      // Blackjack with split and double: four times the bet on every seat.
      expect(bankCoverage(BLACKJACK, bank(500))).toEqual({ need: 30 * 4 * 5, budget: 500 });
    });

    it('has nothing to check for the truco, without a bank or without parameters', () => {
      expect(bankCoverage(TRUCO, bank(4200))).toBeNull();
      expect(bankCoverage(ROULETTE, undefined)).toBeNull();
      expect(
        bankCoverage({ ...ROULETTE, config: undefined } as unknown as CasinoRoom, bank(1)),
      ).toBeNull();
    });

    it('is over the budget only when the round costs more', () => {
      expect(isOverBudget({ need: 600, budget: 600 })).toBe(false);
      expect(isOverBudget({ need: 601, budget: 600 })).toBe(true);
      expect(isOverBudget(null)).toBe(false);
    });
  });

  describe('strip of the summary', () => {
    it('shows units on every coin figure for what a student brings, bets, takes away and costs the bank', () => {
      const stats = roomStats(ROULETTE, i18n, { need: 1050, budget: 4200 });

      expect(values(stats)).toEqual({
        Entrada: '20 a 300 monedas',
        'Apuesta por giro': 'De 5 a 30 fichas',
        'Retiro máximo': '900 monedas',
        'Pago máximo por giro': '1.050 monedas',
      });
      expect(stats.map(stat => stat.coin)).toEqual([true, false, true, true]);
      expect(stats[3]).toMatchObject({ hint: '25 % del presupuesto de la banca', over: false });
    });

    it('marks the payout that goes over the budget', () => {
      const [, , , payout] = roomStats(BLACKJACK, i18n, { need: 600, budget: 200 });

      expect(payout).toMatchObject({ label: 'Pago máximo por ronda', over: true });
      expect(payout.hint).toBe('300 % del presupuesto de la banca');
    });

    it('shows a game figure instead of the bank to whoever has no bank figure', () => {
      expect(values(roomStats(ROULETTE, i18n, null))['Tipos de apuesta']).toBe('3 de 9');
      expect(values(roomStats(BLACKJACK, i18n, null))['Pago del blackjack']).toBe('6 a 5');
    });

    it('shows the match of a truco room with coin units', () => {
      expect(values(roomStats(TRUCO, i18n, null))).toEqual({
        'Apuesta por jugador': '25 monedas',
        'Comisión de la banca': '5 %',
        Modalidad: '2 contra 2',
        Partida: 'A 30 puntos, con flor',
      });
    });
  });

  describe('facts under the strip', () => {
    it('tells the schedule in Argentine time, the sessions (by role and plural) and the waits', () => {
      const facts = roomFacts(BLACKJACK, i18n, true);

      expect(values(roomFacts(ROULETTE, i18n, true))).toEqual({
        Horario: 'De 18:00 a 23:00',
        'Sesiones por día': 'Hasta 3 por alumno',
        'Cierre por inactividad': '10 minutos',
      });
      expect(values(roomFacts(ROULETTE, i18n, false))['Sesiones por día']).toBe('Hasta 3 sesiones');
      expect(
        values(roomFacts({ ...ROULETTE, sessionsPerDay: 1 }, i18n, false))['Sesiones por día'],
      ).toBe('1 sesión');
      expect(
        values(roomFacts({ ...ROULETTE, sessionsPerDay: 1 }, i18n, true))['Sesiones por día'],
      ).toBe('1 por alumno');
      expect(roomFacts(ROULETTE, i18n, true)[0].note).toBe('Hora argentina');
      expect(values(facts)).toEqual({
        Horario: 'Todo el día',
        'Sesiones por día': 'Hasta 2 por alumno',
        'Cierre por inactividad': '90 segundos',
        'Tiempo por turno': '30 segundos',
      });
      expect(facts[0].note).toBeUndefined();
    });

    it('tells the staff that the bank does not play the truco', () => {
      expect(values(roomFacts(TRUCO, i18n, true))['Banca']).toBe(
        'No juega: solo cobra la comisión',
      );
      expect(values(roomFacts(TRUCO, i18n, false))['Banca']).toBeUndefined();
      expect(roomFacts(TRUCO, i18n, false)[2].note).toBe('Fuera de una partida');
    });
  });

  describe('plain-language reading by perspective', () => {
    it('writes in second person (voseo) for students and third person for staff', () => {
      const rouletteForm = roomFormFrom(ROULETTE);
      expect(roomReading(rouletteForm, i18n, 'student')).toEqual([
        'Entrás con 20 a 300 monedas y apostás 5 a 30 fichas por giro.',
        'Si juntás 900 fichas ya no podés apostar y te retirás con todas.',
      ]);
      expect(roomReading(rouletteForm, i18n, 'staff')).toEqual([
        'Un alumno entra con 20 a 300 monedas y apuesta 5 a 30 fichas por giro.',
        'Si junta 900 fichas ya no puede apostar y se retira con todas.',
      ]);

      const trucoForm = roomFormFrom(TRUCO);
      expect(roomReading(trucoForm, i18n, 'student')[0]).toBe(
        'Ponés 25 monedas. Si tu equipo gana, recuperás lo tuyo y sumás 23 monedas; si perdés, te quedás sin nada.',
      );
      expect(roomReading(trucoForm, i18n, 'staff')[0]).toBe(
        'Cada jugador pone 25 monedas. Si su equipo gana, recupera lo suyo y suma 23 monedas; si pierde, se queda sin nada.',
      );
    });
  });

  describe('rules of the game', () => {
    it('groups the blackjack rules by table, plays and times with units', () => {
      const groups = roomRuleGroups(BLACKJACK, i18n);

      expect(groups.map(group => group.title)).toEqual(['Mesa', 'Jugadas', 'Tiempos']);
      expect(values(groups[0].facts)).toEqual({
        'Asientos por mesa': '5 asientos',
        Mazos: '6 mazos',
        'Pago del blackjack': '6 a 5',
      });
      expect(values(groups[1].facts)).toEqual({
        'Se puede doblar': 'Sí',
        'Se puede dividir': 'Sí',
        'Se puede asegurar': 'No',
        'La banca pide con 17 blando': 'Sí',
      });
      expect(values(groups[2].facts)).toEqual({
        'Para apostar': '15 segundos',
        'Por turno': '30 segundos',
      });
    });

    it('groups the truco rules by match and waits', () => {
      const groups = roomRuleGroups(TRUCO, i18n);

      expect(groups.map(group => group.title)).toEqual(['Partida', 'Esperas']);
      expect(values(groups[0].facts)).toEqual({
        Modalidad: '2 contra 2',
        'Puntos de la partida': 'A 30 puntos',
        Flor: 'Con flor',
      });
      expect(values(groups[1].facts)).toEqual({
        'Espera para completar la mesa': '5 minutos',
        'Tolerancia de desconexión': '90 segundos',
        'Por turno': '30 segundos',
      });
    });

    it('has no rule cards for the roulette, whose rules are its bet table', () => {
      expect(roomRuleGroups(ROULETTE, i18n)).toEqual([]);
    });
  });

  it('lists the roulette bet types by group, with the ones not offered', () => {
    const rows = rouletteBetRows(ROULETTE, i18n);

    expect(rows.filter(row => row.group).map(row => row.group)).toEqual([
      'Pleno',
      'Simples',
      'Docena y columna',
    ]);
    expect(rows.find(row => row.id === 'STRAIGHT')).toMatchObject({
      name: 'Pleno',
      payout: '35 a 1',
      cap: '5 fichas',
    });
    expect(rows.find(row => row.id === 'RED')).toMatchObject({
      payout: '1 a 1',
      cap: 'Hasta la apuesta por giro',
    });
    expect(rows.find(row => row.id === 'BLACK')).toMatchObject({
      payout: 'No se ofrece',
      off: true,
    });
    expect(rows).toHaveLength(3 + 9);
    expect(rouletteBetRows(TRUCO, i18n)).toEqual([]);
  });

  it('leaves out what needs the parameters of a room that arrives without them', () => {
    const bare = { roomId: 9, name: 'Sin datos', game: 'BLACKJACK' } as CasinoRoom;

    expect(roomStats(bare, i18n, null)).toEqual([]);
    expect(roomRuleGroups(bare, i18n)).toEqual([]);
    expect(roomFacts(bare, i18n, true).map(fact => fact.label)).toEqual([
      'Horario',
      'Sesiones por día',
      'Cierre por inactividad',
    ]);
  });
});
