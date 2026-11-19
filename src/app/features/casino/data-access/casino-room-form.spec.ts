import { Injector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { describe, expect, it } from 'vitest';

import {
  RoomFormSource,
  RoomFormValue,
  roomFormFrom,
  roomFormSchema,
  toRoomWrite,
} from './casino-room-form';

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

/** The error kinds of the form after applying `change` to `source`, by field. */
function errorsOf(
  source: RoomFormSource,
  change: (value: RoomFormValue) => void = () => undefined,
): Record<string, string | undefined> {
  const value = roomFormFrom(source);
  change(value);
  return runInInjectionContext(TestBed.inject(Injector), () => {
    const fields = form(signal(value), roomFormSchema);
    const kind = (field: { errors(): readonly { kind: string }[] }): string | undefined =>
      field.errors()[0]?.kind;
    return {
      valid: String(fields().valid()),
      name: kind(fields.name()),
      closesAt: kind(fields.closesAt()),
      sessionsPerDay: kind(fields.sessionsPerDay()),
      maxBuyIn: kind(fields.maxBuyIn()),
      maxCashOut: kind(fields.maxCashOut()),
      maxBetPerSpin: kind(fields.maxBetPerSpin()),
      betTypes: kind(fields.betTypes()),
      straightCap: kind(fields.betTypes.STRAIGHT.maxBet()),
      seats: kind(fields.seats()),
      stake: kind(fields.stake()),
      commissionPercent: kind(fields.commissionPercent()),
      waitSeconds: kind(fields.waitSeconds()),
    };
  });
}

describe('casino room form', () => {
  it('fills the form from a roulette template and builds the same room back', () => {
    const value = roomFormFrom(ROULETTE);

    expect(value.template).toBe('EASY');
    expect(value.betTypes.STRAIGHT).toEqual({ payout: '35', maxBet: '5' });
    expect(value.betTypes.DOZEN).toEqual({ payout: '', maxBet: '' });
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

  it('drops the cap of a bet type that is not offered', () => {
    const value = roomFormFrom(ROULETTE);
    value.betTypes.STRAIGHT.payout = '';

    expect(toRoomWrite(value).config).toMatchObject({
      maxBetByType: {},
      payoutByType: { RED: 1 },
    });
  });

  it('keeps the schedule as HH:mm and every blackjack rule', () => {
    const value = roomFormFrom(BLACKJACK);

    expect(value.opensAt).toBe('18:00');
    expect(value.dealerHitsSoft17).toBe(true);
    expect(toRoomWrite(value)).toMatchObject({
      opensAt: '18:00',
      closesAt: '23:30',
      config: BLACKJACK.config,
    });
  });

  it('maps the truco selectors: mode, points and flor', () => {
    const value = roomFormFrom(TRUCO);

    expect(value).toMatchObject({ mode: 'TWO_VS_TWO', points: '30', withFlor: 'yes' });
    value.withFlor = 'no';
    value.points = '15';
    expect(toRoomWrite(value).config).toEqual({ ...TRUCO.config, withFlor: false, points: 15 });
  });

  it('accepts the three sources as they come', () => {
    expect(errorsOf(ROULETTE)['valid']).toBe('true');
    expect(errorsOf(BLACKJACK)['valid']).toBe('true');
    expect(errorsOf(TRUCO)['valid']).toBe('true');
  });

  it('checks the common fields', () => {
    const errors = errorsOf(ROULETTE, value => {
      value.name = '   ';
      value.opensAt = '18:00';
      value.sessionsPerDay = '1.5';
    });

    expect(errors).toMatchObject({ name: 'blank', closesAt: 'pair', sessionsPerDay: 'integer' });
  });

  it('checks the roulette rules of tpi-market', () => {
    const errors = errorsOf(ROULETTE, value => {
      value.maxBuyIn = '5';
      value.maxCashOut = '4';
      value.maxBetPerSpin = '0';
      value.betTypes.STRAIGHT.maxBet = '50';
    });

    expect(errors).toMatchObject({
      maxBuyIn: 'belowMin',
      maxCashOut: 'belowBuyIn',
      maxBetPerSpin: 'min',
      straightCap: 'typeCap',
    });
    expect(
      errorsOf(ROULETTE, value => {
        value.betTypes.STRAIGHT.payout = '';
        value.betTypes.RED.payout = '';
      })['betTypes'],
    ).toBe('noTypes');
  });

  it('checks only the fields of the picked game', () => {
    // A roulette room ignores the empty blackjack and truco fields.
    expect(errorsOf(ROULETTE)).toMatchObject({ seats: undefined, stake: undefined });
    expect(errorsOf(BLACKJACK, value => (value.seats = '6'))['seats']).toBe('range');
    expect(
      errorsOf(TRUCO, value => {
        value.stake = '';
        value.commissionPercent = '51';
        value.waitSeconds = '10';
      }),
    ).toMatchObject({ stake: 'required', commissionPercent: 'range', waitSeconds: 'range' });
  });
});
