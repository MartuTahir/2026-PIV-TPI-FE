import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../../../core/i18n';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import {
  courseLiveText,
  roomBankState,
  roomDangerCommand,
  roomLiveText,
  roomMainCommand,
  roomScheduleText,
  shortRooms,
} from './casino-room-list';
import { CasinoBank, CasinoRoom } from './casino.models';

/** One spin can pay 10 × 35 = 350 coins. */
const ROULETTE: CasinoRoom = {
  roomId: 1,
  name: 'Ruleta',
  game: 'ROULETTE',
  status: 'PUBLISHED',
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

const TRUCO: CasinoRoom = {
  roomId: 2,
  name: 'Truco',
  game: 'TRUCO',
  status: 'DRAFT',
  config: {
    mode: 'ONE_VS_ONE',
    points: 15,
    withFlor: false,
    stake: 25,
    commissionPercent: 5,
    waitSeconds: 300,
    disconnectToleranceSeconds: 90,
  },
};

const bank = (available: number, budget = 5000): CasinoBank => ({
  bankBudget: budget,
  bankBalance: available,
  bankReserved: 0,
  bankAvailable: available,
  refillPeriod: 'WEEK',
});

describe('casino room list rules', () => {
  let i18n: I18nPort;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    i18n = TestBed.inject(I18nPort);
  });

  describe('roomBankState', () => {
    it('marks a published room short when its round costs more than what is available', () => {
      expect(roomBankState(ROULETTE, bank(349), false)).toBe('short');
      expect(roomBankState(ROULETTE, bank(350), false)).toBeNull();
    });

    it('marks a draft or paused room over when its round costs more than the budget, as publishing checks', () => {
      const draft: CasinoRoom = { ...ROULETTE, status: 'DRAFT' };
      expect(roomBankState(draft, bank(0, 349), false)).toBe('over');
      // Publishing checks the budget, not what is available now.
      expect(roomBankState(draft, bank(0, 350), false)).toBeNull();
      expect(roomBankState({ ...ROULETTE, status: 'PAUSED' }, bank(0, 100), false)).toBe('over');
    });

    it('marks a room that is not published as missing the bank only when the course has none', () => {
      const draft: CasinoRoom = { ...ROULETTE, status: 'DRAFT' };
      expect(roomBankState(draft, undefined, true)).toBe('missing');
      // Still loading: nothing to say yet.
      expect(roomBankState(draft, undefined, false)).toBeNull();
      expect(roomBankState(ROULETTE, undefined, true)).toBeNull();
    });

    it('never says anything about a truco room, which does not play against the bank', () => {
      expect(roomBankState(TRUCO, undefined, true)).toBeNull();
      expect(roomBankState(TRUCO, bank(0, 0), false)).toBeNull();
    });
  });

  it('lists the published rooms the bank no longer covers, in order', () => {
    const second: CasinoRoom = { ...ROULETTE, roomId: 3, name: 'Otra' };
    const draft: CasinoRoom = { ...ROULETTE, roomId: 4, status: 'DRAFT' };
    expect(shortRooms([ROULETTE, draft, TRUCO, second], bank(100)).map(r => r.roomId)).toEqual([
      1, 3,
    ]);
    expect(shortRooms([ROULETTE], undefined)).toEqual([]);
  });

  it('keeps publishing in view for a draft or a paused room, and offers pausing or deleting', () => {
    expect(roomMainCommand('DRAFT')).toBe('publish');
    expect(roomMainCommand('PAUSED')).toBe('publish');
    expect(roomMainCommand('PUBLISHED')).toBeNull();
    expect(roomDangerCommand('PUBLISHED')).toBe('pause');
    expect(roomDangerCommand('DRAFT')).toBe('delete');
    expect(roomDangerCommand('PAUSED')).toBe('delete');
  });

  it('reads the schedule and the sessions per day', () => {
    expect(roomScheduleText(ROULETTE, i18n)).toBe('De 18:00 a 23:00 · 3 sesiones por día');
    expect(roomScheduleText({ ...ROULETTE, sessionsPerDay: 1 }, i18n)).toBe(
      'De 18:00 a 23:00 · 1 sesión por día',
    );
    expect(roomScheduleText(TRUCO, i18n)).toBe('Todo el día');
  });

  it('reads who is playing in a room', () => {
    expect(roomLiveText({ ...ROULETTE, playersNow: 0, openTables: 0 }, i18n)).toBe('Nadie jugando');
    expect(roomLiveText({ ...ROULETTE, playersNow: 1, openTables: 0 }, i18n)).toBe(
      '1 alumno jugando',
    );
    expect(roomLiveText({ ...ROULETTE, playersNow: 4, openTables: 1 }, i18n)).toBe(
      '4 alumnos jugando en 1 mesa',
    );
    expect(roomLiveText({ ...ROULETTE, playersNow: 4, openTables: 2 }, i18n)).toBe(
      '4 alumnos jugando en 2 mesas',
    );
    // A draft cannot be played, and an older backend sends no figure.
    expect(roomLiveText({ ...TRUCO, playersNow: 0 }, i18n)).toBeNull();
    expect(roomLiveText(ROULETTE, i18n)).toBeNull();
  });

  it('reads who is playing in the course', () => {
    expect(courseLiveText({ playersNow: 0, roomsWithPlayers: 0, openTables: 0 }, i18n)).toBe(
      'Nadie está jugando ahora',
    );
    expect(courseLiveText({ playersNow: 1, roomsWithPlayers: 1, openTables: 1 }, i18n)).toBe(
      '1 alumno jugando ahora en 1 sala',
    );
    expect(courseLiveText({ playersNow: 1200, roomsWithPlayers: 4, openTables: 3 }, i18n)).toBe(
      '1.200 alumnos jugando ahora en 4 salas',
    );
  });
});
