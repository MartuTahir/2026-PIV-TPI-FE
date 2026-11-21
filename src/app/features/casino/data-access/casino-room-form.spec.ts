import { Injector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FieldTree, form } from '@angular/forms/signals';
import { describe, expect, it } from 'vitest';

import {
  ROOM_LIMITS,
  ROOM_MAX_AMOUNT,
  RoomFormSource,
  RoomFormValue,
  maxRoundPayout,
  previewRoom,
  roomFormFrom,
  roomFormSchema,
  stepOfField,
  toRoomCreate,
  toRoomWrite,
  trucoSplit,
} from './casino-room-form';
import { RouletteConfig } from './casino.models';

const ROULETTE: RoomFormSource = {
  game: 'ROULETTE',
  template: 'EASY',
  name: 'Ruleta fácil',
  sessionsPerDay: 3,
  turnTimeoutSeconds: 60,
  idleTimeoutSeconds: 600,
  config: {
    minBuyIn: 10,
    maxBuyIn: 100,
    maxCashOut: 300,
    minBet: 1,
    maxBetPerSpin: 10,
    maxBetByType: { STRAIGHT: 5 },
    payoutByType: { STRAIGHT: 35, RED: 1 },
  },
};

const BLACKJACK: RoomFormSource = {
  game: 'BLACKJACK',
  name: 'Blackjack',
  opensAt: '18:00:00',
  closesAt: '23:30:00',
  sessionsPerDay: 2,
  turnTimeoutSeconds: 30,
  idleTimeoutSeconds: 600,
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

const TRUCO: RoomFormSource = {
  game: 'TRUCO',
  name: 'Truco',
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

const SOURCES = { ROULETTE, BLACKJACK, TRUCO };

/** Every error kind of one field of the form, after applying `change` to `source`. */
function kindsOf(
  source: RoomFormSource,
  pick: (fields: FieldTree<RoomFormValue>) => FieldTree<unknown>,
  change: (value: RoomFormValue) => void = () => undefined,
): string[] {
  const value = roomFormFrom(source);
  change(value);
  return runInInjectionContext(TestBed.inject(Injector), () => {
    const fields = form(signal(value), roomFormSchema);
    return pick(fields)()
      .errors()
      .map(error => error.kind);
  });
}

/** Whether the whole form is valid after `change`. */
function validAfter(
  source: RoomFormSource,
  change: (value: RoomFormValue) => void = () => undefined,
): boolean {
  const value = roomFormFrom(source);
  change(value);
  return runInInjectionContext(TestBed.inject(Injector), () =>
    form(signal(value), roomFormSchema)().valid(),
  );
}

type TextKey = {
  [K in keyof RoomFormValue]: RoomFormValue[K] extends string ? K : never;
}[keyof RoomFormValue];

describe('casino room form: values', () => {
  it('fills the form from a roulette template and builds the same room back', () => {
    const value = roomFormFrom(ROULETTE);

    expect(value.template).toBe('EASY');
    expect(value.allDay).toBe(true);
    expect(value.betTypes.STRAIGHT).toEqual({ on: true, payout: '35', maxBet: '5' });
    expect(value.betTypes.DOZEN).toEqual({ on: false, payout: '', maxBet: '' });
    expect(toRoomWrite(value)).toEqual({
      name: 'Ruleta fácil',
      opensAt: null,
      closesAt: null,
      sessionsPerDay: 3,
      turnTimeoutSeconds: 60,
      idleTimeoutSeconds: 600,
      config: ROULETTE.config,
    });
  });

  it('keeps what was typed for a type turned off, but sends none of it', () => {
    const value = roomFormFrom(ROULETTE);
    value.betTypes.STRAIGHT.on = false;

    expect(value.betTypes.STRAIGHT).toMatchObject({ payout: '35', maxBet: '5' });
    expect(toRoomWrite(value).config).toMatchObject({
      maxBetByType: {},
      payoutByType: { RED: 1 },
    });
  });

  it('keeps the schedule as HH:mm and every blackjack rule', () => {
    const value = roomFormFrom(BLACKJACK);

    expect(value.allDay).toBe(false);
    expect(value.opensAt).toBe('18:00');
    expect(value.dealerHitsSoft17).toBe(true);
    expect(toRoomWrite(value)).toMatchObject({
      opensAt: '18:00',
      closesAt: '23:30',
      config: BLACKJACK.config,
    });
  });

  it('sends no schedule when the room is open all day, whatever times were typed', () => {
    const value = roomFormFrom(BLACKJACK);
    value.allDay = true;

    expect(toRoomWrite(value)).toMatchObject({ opensAt: null, closesAt: null });
  });

  it('maps the truco selectors: mode, points and flor', () => {
    const value = roomFormFrom(TRUCO);

    expect(value).toMatchObject({ mode: 'TWO_VS_TWO', points: '30', withFlor: 'yes' });
    value.withFlor = 'no';
    value.points = '15';
    expect(toRoomWrite(value).config).toEqual({ ...TRUCO.config, withFlor: false, points: 15 });
  });

  it('creates a roulette without a turn time, so tpi-market takes the one of its template', () => {
    const roulette = toRoomCreate(roomFormFrom(ROULETTE));
    const blackjack = toRoomCreate(roomFormFrom(BLACKJACK));

    expect('turnTimeoutSeconds' in roulette).toBe(false);
    expect(roulette).toMatchObject({ game: 'ROULETTE', template: 'EASY' });
    expect(blackjack.turnTimeoutSeconds).toBe(30);
  });

  it('sends back the saved turn time of a roulette on an edit, which requires it', () => {
    expect(toRoomWrite(roomFormFrom(ROULETTE)).turnTimeoutSeconds).toBe(60);
  });

  it('reads what is not a whole number yet as 0 in the preview', () => {
    const value = roomFormFrom(ROULETTE);
    value.minBuyIn = '';
    value.maxBuyIn = 'abc';

    expect(previewRoom(value)).toMatchObject({
      name: 'Ruleta fácil',
      openNow: true,
      config: { minBuyIn: 0, maxBuyIn: 0, maxCashOut: 300 },
    });
  });

  it('places every field in the step that shows it', () => {
    expect(stepOfField('name')).toBe('room');
    expect(stepOfField('closesAt')).toBe('room');
    expect(stepOfField('maxBet')).toBe('coins');
    expect(stepOfField('stake')).toBe('coins');
    expect(stepOfField('betTypes')).toBe('rules');
    expect(stepOfField('turnTimeoutSeconds')).toBe('rules');
  });
});

describe('casino room form: bank and truco', () => {
  it('pays the largest bet per spin times the best payout offered (roulette)', () => {
    const value = roomFormFrom(ROULETTE);

    expect(maxRoundPayout(value)).toBe(350);
    value.betTypes.STRAIGHT.on = false;
    expect(maxRoundPayout(value)).toBe(10);
  });

  it('reserves the largest bet on every seat as tpi-market does (blackjack)', () => {
    const value = roomFormFrom(BLACKJACK);
    // Double only: times 2.
    expect(maxRoundPayout(value)).toBe(30 * 2 * 5);
    value.allowSplit = true;
    expect(maxRoundPayout(value)).toBe(30 * 4 * 5);
    value.allowSplit = false;
    value.allowDouble = false;
    // Natural 6 to 5, rounded up: 36 per seat.
    expect(maxRoundPayout(value)).toBe(36 * 5);
    value.blackjackPayout = 'THREE_TO_TWO';
    value.maxBet = '7';
    // 7 × 3 / 2 = 10.5, rounded up.
    expect(maxRoundPayout(value)).toBe(11 * 5);
  });

  it('has no payout to check for the truco nor while a number is incomplete', () => {
    expect(maxRoundPayout(roomFormFrom(TRUCO))).toBeNull();
    const value = roomFormFrom(BLACKJACK);
    value.seats = '';
    expect(maxRoundPayout(value)).toBeNull();
  });

  it('settles a truco match with the arithmetic of tpi-market', () => {
    // 2 vs 2, 25 each, 5 %: the losers lose 50, the bank keeps ceil(2.5) = 3, each winner gets 23.
    expect(trucoSplit(roomFormFrom(TRUCO))).toEqual({ stake: 25, eachWinner: 23, bank: 4 });
    const value = roomFormFrom(TRUCO);
    value.mode = 'ONE_VS_ONE';
    value.commissionPercent = '0';
    expect(trucoSplit(value)).toEqual({ stake: 25, eachWinner: 25, bank: 0 });
    value.mode = 'THREE_VS_THREE';
    value.stake = '50';
    value.commissionPercent = '10';
    expect(trucoSplit(value)).toEqual({ stake: 50, eachWinner: 45, bank: 15 });
  });

  it('keeps the largest roulette room under the 32-bit limit tpi-market checks', () => {
    const [, payout] = ROOM_LIMITS.payout;
    expect(ROOM_MAX_AMOUNT * payout + ROOM_MAX_AMOUNT).toBeLessThanOrEqual(2_147_483_647);
  });
});

describe('casino room form: rules', () => {
  it('accepts the three sources as they come', () => {
    expect(validAfter(ROULETTE)).toBe(true);
    expect(validAfter(BLACKJACK)).toBe(true);
    expect(validAfter(TRUCO)).toBe(true);
  });

  /** Fields with a closed range, per game: each one is checked at both edges, in and out. */
  const RANGES: [keyof typeof SOURCES, TextKey & keyof typeof ROOM_LIMITS][] = [
    ['ROULETTE', 'sessionsPerDay'],
    ['ROULETTE', 'idleTimeoutSeconds'],
    ['ROULETTE', 'maxBetPerSpin'],
    ['ROULETTE', 'maxCashOut'],
    ['BLACKJACK', 'turnTimeoutSeconds'],
    ['BLACKJACK', 'seats'],
    ['BLACKJACK', 'decks'],
    ['BLACKJACK', 'bettingWindowSeconds'],
    ['BLACKJACK', 'maxBet'],
    ['TRUCO', 'turnTimeoutSeconds'],
    ['TRUCO', 'stake'],
    ['TRUCO', 'commissionPercent'],
    ['TRUCO', 'waitSeconds'],
    ['TRUCO', 'disconnectToleranceSeconds'],
  ];
  for (const [game, key] of RANGES) {
    it(`keeps ${key} of the ${game.toLowerCase()} within ${ROOM_LIMITS[key].join('–')}`, () => {
      const [min, max] = ROOM_LIMITS[key];
      const kinds = (raw: string): string[] =>
        kindsOf(
          SOURCES[game],
          fields => fields[key],
          value => (value[key] = raw),
        );

      expect(kinds(String(min))).not.toContain('range');
      expect(kinds(String(max))).not.toContain('range');
      expect(kinds(String(max + 1))).toContain('range');
      if (min > 0) expect(kinds(String(min - 1))).toContain('range');
      expect(kinds('')).toContain('required');
    });
  }

  it('takes only whole numbers', () => {
    for (const raw of ['1.5', '-1', '1e3', 'abc', '2,5']) {
      expect(
        kindsOf(
          ROULETTE,
          fields => fields.sessionsPerDay,
          value => (value.sessionsPerDay = raw),
        ),
      ).toEqual(['integer']);
    }
  });

  it('requires a name of up to 150 characters that is not only spaces', () => {
    const name = (raw: string): string[] =>
      kindsOf(
        ROULETTE,
        fields => fields.name,
        value => (value.name = raw),
      );

    expect(name('   ')).toContain('blank');
    expect(name('')).toContain('required');
    expect(name('a'.repeat(150))).toEqual([]);
    expect(name('a'.repeat(151))).toContain('maxLength');
  });

  it('asks for both times only when the room has a schedule, and two different ones', () => {
    const closes = (change: (value: RoomFormValue) => void): string[] =>
      kindsOf(BLACKJACK, fields => fields.closesAt, change);
    const opens = (change: (value: RoomFormValue) => void): string[] =>
      kindsOf(BLACKJACK, fields => fields.opensAt, change);

    expect(closes(() => undefined)).toEqual([]);
    expect(closes(value => (value.closesAt = ''))).toContain('required');
    expect(opens(value => (value.opensAt = ''))).toContain('required');
    expect(closes(value => (value.closesAt = '18:00'))).toContain('sameTime');
    expect(closes(value => (value.closesAt = '18:01'))).toEqual([]);
    expect(
      closes(value => {
        value.allDay = true;
        value.closesAt = '18:00';
      }),
    ).toEqual([]);
  });

  it('keeps the buy-in, the cash-out and the bets in order', () => {
    const kinds = (source: RoomFormSource, key: TextKey, raw: string): string[] =>
      kindsOf(
        source,
        fields => fields[key],
        value => (value[key] = raw),
      );

    // Largest buy-in: not below the smallest (10).
    expect(kinds(ROULETTE, 'maxBuyIn', '10')).not.toContain('belowMin');
    expect(kinds(ROULETTE, 'maxBuyIn', '9')).toContain('belowMin');
    // Cash-out: not below the largest buy-in (100).
    expect(kinds(ROULETTE, 'maxCashOut', '100')).not.toContain('belowBuyIn');
    expect(kinds(ROULETTE, 'maxCashOut', '99')).toContain('belowBuyIn');
    // Largest bet per spin, or per round: not below the smallest bet.
    expect(kinds(ROULETTE, 'maxBetPerSpin', '1')).not.toContain('belowMin');
    expect(kinds(BLACKJACK, 'maxBet', '5')).not.toContain('belowMin');
    expect(kinds(BLACKJACK, 'maxBet', '4')).toContain('belowMin');
    // Smallest bet: not above the largest buy-in, in both banked games.
    expect(kinds(ROULETTE, 'minBet', '100')).not.toContain('aboveBuyIn');
    expect(kinds(ROULETTE, 'minBet', '101')).toContain('aboveBuyIn');
    expect(kinds(BLACKJACK, 'minBet', '300')).not.toContain('aboveBuyIn');
    expect(kinds(BLACKJACK, 'minBet', '301')).toContain('aboveBuyIn');
  });

  it('recomputes a rule as soon as the field it depends on changes', () => {
    const value = signal(roomFormFrom(ROULETTE));
    runInInjectionContext(TestBed.inject(Injector), () => {
      const fields = form(value, roomFormSchema);
      expect(fields.maxCashOut().errors()).toEqual([]);

      fields.maxBuyIn().value.set('500');
      expect(
        fields
          .maxCashOut()
          .errors()
          .map(error => error.kind),
      ).toEqual(['belowBuyIn']);

      fields.maxBuyIn().value.set('300');
      expect(fields.maxCashOut().errors()).toEqual([]);
    });
  });

  it('asks for at least one bet type', () => {
    const none = (value: RoomFormValue): void => {
      for (const type of Object.keys(value.betTypes) as (keyof RoomFormValue['betTypes'])[]) {
        value.betTypes[type].on = false;
      }
    };

    expect(kindsOf(ROULETTE, fields => fields.betTypes, none)).toContain('noTypes');
    expect(kindsOf(ROULETTE, fields => fields.betTypes)).toEqual([]);
  });

  it('checks the payout and the cap of an offered type, and ignores a type turned off', () => {
    const straight = (part: 'payout' | 'maxBet', raw: string, on = true): string[] =>
      kindsOf(
        ROULETTE,
        fields => fields.betTypes.STRAIGHT[part],
        value => {
          value.betTypes.STRAIGHT[part] = raw;
          value.betTypes.STRAIGHT.on = on;
        },
      );

    expect(straight('payout', '1')).toEqual([]);
    expect(straight('payout', '35')).toEqual([]);
    expect(straight('payout', '36')).toContain('range');
    expect(straight('payout', '0')).toContain('range');
    expect(straight('payout', '')).toContain('required');
    // The cap is optional, and stays between the smallest bet (1) and the largest per spin (10).
    expect(straight('maxBet', '')).toEqual([]);
    expect(straight('maxBet', '1')).toEqual([]);
    expect(straight('maxBet', '10')).toEqual([]);
    expect(straight('maxBet', '11')).toContain('typeCap');
    // Turned off: its values are kept, but nothing is checked.
    expect(straight('payout', '', false)).toEqual([]);
    expect(straight('maxBet', '99', false)).toEqual([]);
    expect(
      validAfter(ROULETTE, value => {
        value.betTypes.STRAIGHT.on = false;
        value.betTypes.STRAIGHT.payout = 'x';
      }),
    ).toBe(true);
  });

  it('checks only the fields of the picked game, and no turn time for the roulette', () => {
    expect(kindsOf(ROULETTE, fields => fields.seats)).toEqual([]);
    expect(kindsOf(ROULETTE, fields => fields.stake)).toEqual([]);
    expect(
      kindsOf(
        ROULETTE,
        fields => fields.turnTimeoutSeconds,
        value => (value.turnTimeoutSeconds = '1'),
      ),
    ).toEqual([]);
    expect(kindsOf(TRUCO, fields => fields.minBuyIn)).toEqual([]);
    expect(kindsOf(BLACKJACK, fields => fields.maxBetPerSpin)).toEqual([]);
  });

  it('keeps the roulette config of the source when every rule passes', () => {
    const config = toRoomWrite(roomFormFrom(ROULETTE)).config as RouletteConfig;
    expect(config.payoutByType).toEqual({ STRAIGHT: 35, RED: 1 });
  });
});
