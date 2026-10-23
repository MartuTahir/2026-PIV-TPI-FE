import { expect } from 'vitest';

import {
  AuctionFormValue,
  auctionFormErrors,
  emptyAuctionForm,
  formFromAuction,
  toAuctionPatch,
  toLaunchRequest,
} from './auction-form';

const shield: AuctionFormValue = {
  ...emptyAuctionForm(),
  templateId: 'shield',
  itemType: 'SHIELD',
  name: 'Escudo del final',
  charges: '2',
  applies: 'THEORETICAL_ONLY',
  mode: 'VISIBLE',
  days: '3',
  hours: '0',
  base: '120',
  increment: '10',
  finalPhase: '30',
};

describe('auction-form', () => {
  it('builds the swagger launch body of a visible shield auction', () => {
    expect(toLaunchRequest(shield)).toEqual({
      mode: 'VISIBLE',
      durationMinutes: 4320,
      finalPhaseMinutes: 30,
      minIncrement: 10,
      baseAmount: 120,
      lot: {
        templateId: 'shield',
        name: 'Escudo del final',
        configuration: { charges: 2, applicableChallenges: 'THEORETICAL_ONLY' },
      },
    });
  });

  it('drops the visible-only rules and the empty optional fields of a blind booster', () => {
    expect(
      toLaunchRequest({
        ...emptyAuctionForm(),
        templateId: 'boost_xp',
        itemType: 'BOOST_XP',
        multiplier: '1,5',
        boostMode: 'PER_EXAM',
        attempts: '1',
        consumption: 'CONSUME_ON_PASS_ONLY',
        mode: 'BLIND',
        days: '',
        hours: '2',
        increment: '10',
        finalPhase: '30',
      }),
    ).toEqual({
      mode: 'BLIND',
      durationMinutes: 120,
      lot: {
        templateId: 'boost_xp',
        configuration: {
          multiplier: 1.5,
          boostMode: 'PER_EXAM',
          attempts: 1,
          consumptionRule: 'CONSUME_ON_PASS_ONLY',
        },
      },
    });
  });

  it('checks each step: template, mechanics, rules and opening', () => {
    expect(auctionFormErrors(emptyAuctionForm(), 0)).toEqual({ templateId: 'template' });
    expect(auctionFormErrors({ ...shield, charges: '0' }, 1)).toEqual({ charges: 'charges' });
    expect(
      auctionFormErrors(
        {
          ...shield,
          itemType: 'BOOST_COINS',
          multiplier: '1',
          boostMode: 'TTL',
          boostDuration: '',
        },
        1,
      ),
    ).toEqual({ multiplier: 'multiplier', boostDuration: 'boostDuration' });
    expect(auctionFormErrors({ ...shield, days: '15', hours: '0' }, 2)).toEqual({
      duration: 'duration',
    });
    expect(auctionFormErrors({ ...shield, days: '0', hours: '0' }, 2)).toEqual({
      duration: 'duration',
    });
    // The final phase is required for a visible auction and shorter than the duration.
    expect(auctionFormErrors({ ...shield, finalPhase: '' }, 2)).toEqual({
      finalPhase: 'finalPhase',
    });
    expect(auctionFormErrors({ ...shield, days: '', hours: '1', finalPhase: '60' }, 2)).toEqual({
      finalPhase: 'finalPhase',
    });
    expect(auctionFormErrors({ ...shield, mode: 'BLIND', finalPhase: '' }, 2)).toEqual({});
    expect(auctionFormErrors({ ...shield, launch: 'SCHEDULED', start: '' }, 3)).toEqual({
      start: 'start',
    });
    expect(auctionFormErrors({ ...shield, launch: 'DRAFT' }, 3)).toEqual({});
  });

  it('fills the form from a saved draft', () => {
    const form = formFromAuction({
      id: 'a1',
      status: 'SCHEDULED',
      mode: 'VISIBLE',
      version: 2,
      lot: {
        templateId: 'shield',
        itemType: 'SHIELD',
        name: 'Escudo',
        configuration: { charges: 3, applicableChallenges: 'ALL' },
      },
      durationMinutes: 1500,
      finalPhaseMinutes: 30,
      baseAmount: null,
      scheduledStartAt: '2026-10-28T09:00:00',
    });
    expect(form).toEqual(
      expect.objectContaining({
        templateId: 'shield',
        name: 'Escudo',
        charges: '3',
        applies: 'ALL',
        days: '1',
        hours: '1',
        base: '',
        finalPhase: '30',
        launch: 'SCHEDULED',
        start: '2026-10-28T09:00',
      }),
    );
  });

  it('patches a draft with the version and clears the emptied optional fields', () => {
    expect(toAuctionPatch({ ...shield, base: '', increment: '' }, 7, false)).toEqual({
      version: 7,
      mode: 'VISIBLE',
      durationMinutes: 4320,
      finalPhaseMinutes: 30,
      minIncrement: null,
      baseAmount: null,
      lot: {
        templateId: 'shield',
        name: 'Escudo del final',
        configuration: { charges: 2, applicableChallenges: 'THEORETICAL_ONLY' },
      },
    });
    expect(
      toAuctionPatch({ ...shield, launch: 'SCHEDULED', start: '2026-10-28T09:00' }, 7, true)
        .scheduledStartAt,
    ).toBe('2026-10-28T09:00:00');
  });
});
